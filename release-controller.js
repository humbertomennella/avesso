/* AVESSO Release Controller 2026-12-11
   Detecta deploy novo e avisa com banner (NOVA VERSÃO), sem recarregar
   sozinho: quem decide é o usuário (atualizar agora / depois).

   Por que não só o Service Worker: até 11/12/2026 a detecção dependia
   exclusivamente de controllerchange/updatefound, ou seja, de o sw.js
   mudar de bytes. Como o sw.js é estático entre PRs (SHELL_CACHE
   travado por assert do pages.yml), registration.update() nunca
   encontrava worker novo e o banner nunca disparou nos deploys —
   Humberto teve que atualizar na mão.

   Detecção atual (tudo com cache:'no-store' + query única, para furar
   o cache do GitHub Pages/CDN; fetch() tem destination vazia, então o
   handler de fetch do sw.js — que só intercepta navigate/script/style/
   manifest/font — não serve cópia velha do shell):
   1. version.json remoto vs <meta name="avesso-build"> da página em
      execução. Hoje o version.json é estático no repo; se um dia o CI
      gerar esse arquivo a cada deploy (build = SHA do commit), este
      sinal sozinho cobre qualquer PR, inclusive as que só mexem em
      JS/CSS sem tocar no index.html.
   2. index.html remoto: meta avesso-build + carimbos ?v= dos
      <link>/<script> comparados com os da página em execução. Cobre
      página aberta de um deploy anterior (cache/sessão longa) sempre
      que a PR bumpa algum ?v= ou a meta — convenção já usada no repo.
   3. Baseline de conteúdo: hash do index.html e do sw.js e headers
      (ETag/Last-Modified/Content-Length via HEAD) dos assets
      principais, capturados na primeira verificação. Qualquer byte
      diferente depois disso = deploy novo, mesmo sem bump de ?v=.
      Limite conhecido: se o deploy aconteceu ANTES da primeira
      verificação e não mudou index/meta/version.json, o baseline já
      nasce novo e esse sinal não vê — os sinais 1 e 2 cobrem esse
      caso quando há carimbo; o version.json gerado no CI cobriria
      todos.
   4. Service Worker (controllerchange / evento avesso:update-ready
      do app.js) continua como sinal extra quando o sw.js muda.

   Verificação: no load, ao voltar foco/visibilidade, ao voltar a
   rede e a cada ~5 min (com throttle para foco repetido).
   Dispensar guarda a versão dispensada (localStorage): a mesma
   versão não volta, a próxima versão avisa de novo. */

const RELEASE_CONTROLLER_VERSION='20261211-atualizacao1';
const UPDATE_CHECK_MS=5*60_000;
const MIN_CHECK_GAP_MS=20_000;
const DISMISSED_KEY='avesso.update.dismissed-build';
/* Assets vigiados por HEAD: os que uma PR típica muda sem
   necessariamente tocar no index.html. HEAD não baixa o corpo
   (app.js tem ~477 KB) e o sw.js ignora métodos != GET. */
const HEAD_WATCHLIST=[
  'app.js',
  'styles.css',
  'mobile-ux.css',
  'mobile-ux.js',
  'desktop-ux.js',
  'trilha-player.js'
];

let pendingId=null;
let registration=null;
let reloading=false;
let lastCheckAt=0;
let checkInFlight=null;
const baselines=new Map();
let hadController=Boolean(navigator.serviceWorker?.controller);

function q(selector,root=document){return root.querySelector(selector);}
function qa(selector,root=document){return [...root.querySelectorAll(selector)];}

function ensureReleaseStyles(){
  if(q('link[data-avesso-release-controller]'))return;
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href=new URL(`release-controller.css?v=${RELEASE_CONTROLLER_VERSION}`,import.meta.url).href;
  link.dataset.avessoReleaseController=RELEASE_CONTROLLER_VERSION;
  document.head.appendChild(link);
}

function ensureUpdateIndicator(){
  let node=q('#avesso-release-indicator');
  if(node)return node;
  node=document.createElement('section');
  node.id='avesso-release-indicator';
  node.className='avesso-release-indicator';
  node.setAttribute('role','status');
  node.setAttribute('aria-live','assertive');
  node.setAttribute('aria-atomic','true');
  node.innerHTML=`
    <span class="avesso-release-icon" aria-hidden="true">↻</span>
    <span class="avesso-release-copy">
      <b>NOVA VERSÃO // AVESSO</b>
      <small data-release-status>uma atualização chegou. atualize quando quiser — nada recarrega sozinho.</small>
    </span>
    <span class="avesso-release-actions">
      <button type="button" data-release-restart-now>atualizar agora</button>
      <button type="button" data-release-dismiss>depois</button>
    </span>`;
  q('[data-release-restart-now]',node).addEventListener('click',()=>restartNow());
  q('[data-release-dismiss]',node).addEventListener('click',()=>dismissUpdate());
  document.body.appendChild(node);
  return node;
}

function setIndicatorStatus(message,mode='ready'){
  const node=ensureUpdateIndicator();
  node.dataset.mode=mode;
  q('[data-release-status]',node).textContent=message;
}

/* --- som/vibração/notificação: aviso discreto, sem reinício forçado --- */
let audioContext=null;
let audioArmed=false;
function armUpdateSound(){
  if(audioArmed)return;
  const unlock=()=>{
    audioArmed=true;
    try{
      const AudioCtx=window.AudioContext||window.webkitAudioContext;
      if(AudioCtx){
        audioContext=audioContext||new AudioCtx();
        audioContext.resume?.().catch(()=>{});
      }
    }catch{}
    document.removeEventListener('pointerdown',unlock,true);
    document.removeEventListener('keydown',unlock,true);
  };
  document.addEventListener('pointerdown',unlock,true);
  document.addEventListener('keydown',unlock,true);
}

function playUpdateSound(){
  try{
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtx)return;
    audioContext=audioContext||new AudioCtx();
    audioContext.resume?.().catch(()=>{});
    const now=audioContext.currentTime;
    [659.25,880].forEach((frequency,index)=>{
      const oscillator=audioContext.createOscillator();
      const gain=audioContext.createGain();
      const start=now+(index*.16);
      oscillator.type='square';
      oscillator.frequency.setValueAtTime(frequency,start);
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(.055,start+.015);
      gain.gain.exponentialRampToValueAtTime(.0001,start+.11);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start+.12);
    });
  }catch{}
  try{navigator.vibrate?.([70,45,90]);}catch{}
}

function showSystemNotification(){
  try{
    if(!document.hidden||!('Notification' in window)||Notification.permission!=='granted')return;
    const notification=new Notification('AVESSO // nova versão disponível',{
      body:'Volte ao AVESSO e toque em "atualizar agora" quando quiser.',
      icon:new URL('assets/avesso-app-icon.svg',import.meta.url).href,
      tag:'avesso-release-update',
      silent:true
    });
    window.setTimeout(()=>notification.close(),7000);
  }catch{}
}

/* --- trabalho em andamento só muda o texto, nunca força reload --- */
function inputHasValue(selector){
  const field=q(selector);
  return Boolean(field&&String(field.value||'').trim());
}
function fileHasValue(selector){
  const field=q(selector);
  return Boolean(field?.files?.length);
}
function hasUnsavedWork(){
  if(q('[aria-busy="true"]'))return true;
  if(q('#story-camera-panel:not(.hidden)'))return true;
  const active=document.activeElement;
  if(active&&(
    active.matches?.('textarea,input:not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"])')||
    active.isContentEditable
  )){
    const value='value' in active?String(active.value||''):String(active.textContent||'');
    if(value.trim())return true;
  }
  if(['#post-body','#dm-input','#story-body'].some(inputHasValue))return true;
  if(['#post-image','#post-gif-file','#dm-file-input','#story-image'].some(fileHasValue))return true;
  return qa('dialog[open]').some(dialog=>
    !dialog.matches('#story-view-dialog,.avesso-discovery-dialog')
  );
}

/* --- identidade da versão em execução vs remota --- */
function currentBuild(){
  return q('meta[name="avesso-build"]')?.getAttribute('content')?.trim()||'';
}

/* Carimbos ?v= por arquivo (basename -> versão). No DOM entram também
   CSS injetados em runtime (polish/avesso-ui/account-center/este
   controller), que não estão no index.html estático; por isso a
   comparação é só sobre os arquivos que o index remoto declara. */
function domStamps(){
  const stamps=new Map();
  qa('link[href*="?v="],script[src*="?v="]').forEach(node=>{
    if(node.dataset?.avessoReleaseController)return;
    const raw=node.getAttribute('href')||node.getAttribute('src')||'';
    const match=raw.match(/([^/?#]+)\?v=([^&#]+)/);
    if(match)stamps.set(match[1],match[2]);
  });
  return stamps;
}

function remoteIndexFingerprint(html){
  const build=html.match(/<meta[^>]+name="avesso-build"[^>]+content="([^"]*)"/i)?.[1]?.trim()
    ||html.match(/<meta[^>]+content="([^"]*)"[^>]+name="avesso-build"/i)?.[1]?.trim()
    ||'';
  const stamps=new Map();
  for(const match of html.matchAll(/<(?:link|script)\b[^>]*?(?:href|src)="([^"]+\?v=[^"]+)"/gi)){
    const stamp=match[1].match(/([^/?#]+)\?v=([^&#]+)/);
    if(stamp)stamps.set(stamp[1],stamp[2]);
  }
  return {build,stamps};
}

function indexDiffersFromDom(remote){
  if(remote.build&&currentBuild()&&remote.build!==currentBuild())return true;
  const dom=domStamps();
  for(const [file,version] of remote.stamps){
    if(dom.get(file)!==version)return true;
  }
  return false;
}

/* Hash curto e estável (FNV-1a) — só para identificar a versão
   pendente/dispensada, não é segurança. */
function shortHash(text){
  let hash=0x811c9dc5;
  for(let i=0;i<text.length;i++){
    hash^=text.charCodeAt(i);
    hash=Math.imul(hash,0x01000193)>>>0;
  }
  return hash.toString(36);
}

function dismissedBuild(){
  try{return localStorage.getItem(DISMISSED_KEY)||'';}catch{return '';}
}

function showUpdate(id){
  if(!id||reloading)return false;
  if(dismissedBuild()===id){
    document.documentElement.dataset.avessoUpdate='dismissed';
    return false;
  }
  const isNew=pendingId!==id;
  pendingId=id;
  document.body.classList.add('avesso-release-pending');
  document.documentElement.dataset.avessoUpdate='ready';
  ensureUpdateIndicator().classList.add('show');
  setIndicatorStatus(hasUnsavedWork()
    ?'atualização pronta // aguardando você terminar o que está fazendo'
    :'uma atualização chegou. atualize quando quiser — nada recarrega sozinho.');
  if(isNew){
    playUpdateSound();
    showSystemNotification();
  }
  return true;
}

function hideUpdate(){
  pendingId=null;
  document.body.classList.remove('avesso-release-pending');
  q('#avesso-release-indicator')?.classList.remove('show');
}

function dismissUpdate(){
  if(pendingId){
    try{localStorage.setItem(DISMISSED_KEY,pendingId);}catch{}
    document.documentElement.dataset.avessoUpdate='dismissed';
  }
  hideUpdate();
}

/* "Atualizar agora": pede worker novo, acorda quem estiver waiting,
   limpa o cache do shell e recarrega — o reload busca código novo
   (o fetch do sw.js já é no-store para o shell). O evento cancelável
   avesso:update-reload é o gancho de teste/extensão: quem chama
   preventDefault() assume o reload. */
async function restartNow(){
  if(reloading)return;
  setIndicatorStatus('atualizando o sistema...','restarting');
  document.documentElement.classList.add('avesso-system-restarting');
  try{
    sessionStorage.setItem('avesso.release.last-restart',`${pendingId||RELEASE_CONTROLLER_VERSION}:${Date.now()}`);
  }catch{}
  document.documentElement.dataset.avessoUpdateReload=pendingId||'1';
  const proceed=window.dispatchEvent(new CustomEvent('avesso:update-reload',{
    cancelable:true,
    detail:{build:pendingId}
  }));
  if(!proceed){
    document.documentElement.classList.remove('avesso-system-restarting');
    return;
  }
  reloading=true;
  try{
    const current=registration||await ensureWorkerRegistration();
    if(current){
      await Promise.race([
        current.update().catch(()=>{}),
        new Promise(resolve=>window.setTimeout(resolve,1500))
      ]);
      current.waiting?.postMessage({type:'SKIP_WAITING'});
    }
  }catch{}
  try{
    if('caches' in window){
      const keys=await caches.keys();
      await Promise.all(keys
        .filter(key=>key.startsWith('avesso-shell-'))
        .map(key=>caches.delete(key)));
    }
  }catch{}
  location.reload();
}

/* --- verificação remota --- */
function freshUrl(path){
  const url=new URL(path,import.meta.url);
  /* Query única: cache:'no-store' fura o cache do navegador, mas o
     CDN do GitHub Pages pode servir cópia de até ~10 min; a query
     força miss. São arquivos pequenos, a cada ~5 min. */
  url.searchParams.set('avesso-check',String(Date.now()));
  return url.href;
}

async function fetchFreshText(path){
  try{
    const response=await fetch(freshUrl(path),{cache:'no-store',credentials:'same-origin'});
    if(!response.ok)return null;
    return await response.text();
  }catch{return null;}
}

async function fetchHeadSignature(path){
  try{
    const response=await fetch(freshUrl(path),{method:'HEAD',cache:'no-store',credentials:'same-origin'});
    if(!response.ok)return null;
    const signature=[
      response.headers.get('etag')||'',
      response.headers.get('last-modified')||'',
      response.headers.get('content-length')||''
    ].join('|');
    return signature.replaceAll('|','')?signature:null;
  }catch{return null;}
}

/* Registra baseline na primeira observação; depois, diferente =
   deploy. Retorna true só quando já havia baseline e ele mudou. */
function baselineChanged(key,signature){
  if(!signature)return false;
  if(!baselines.has(key)){
    baselines.set(key,signature);
    return false;
  }
  return baselines.get(key)!==signature;
}

async function checkForUpdates({force=false}={}){
  if(reloading||!navigator.onLine)return pendingId;
  if(document.visibilityState==='hidden'&&!force)return pendingId;
  const now=Date.now();
  if(!force&&now-lastCheckAt<MIN_CHECK_GAP_MS)return pendingId;
  if(checkInFlight)return checkInFlight;
  lastCheckAt=now;
  checkInFlight=(async()=>{
    /* O SW continua sendo consultado: se o sw.js mudou, o worker
       novo instala (skipWaiting no install) e o controllerchange
       também avisa. Mas ele não é mais o único sinal. */
    ensureWorkerRegistration()
      .then(current=>current?.update().catch(()=>{}))
      .catch(()=>{});

    const [versionText,indexText,swText,...headSignatures]=await Promise.all([
      fetchFreshText('version.json'),
      fetchFreshText('index.html'),
      fetchFreshText('sw.js'),
      ...HEAD_WATCHLIST.map(fetchHeadSignature)
    ]);

    let remoteBuild='';
    try{remoteBuild=String(JSON.parse(versionText||'{}').build||'').trim();}catch{}
    const buildDiffers=Boolean(remoteBuild&&currentBuild()&&remoteBuild!==currentBuild());

    let indexDiffers=false;
    let indexHash='';
    if(indexText){
      indexHash=shortHash(indexText);
      indexDiffers=indexDiffersFromDom(remoteIndexFingerprint(indexText))
        ||baselineChanged('index.html',indexHash);
    }
    const swDiffers=swText?baselineChanged('sw.js',shortHash(swText)):false;
    const changedAssets=HEAD_WATCHLIST.filter((file,index)=>
      baselineChanged(file,headSignatures[index]));

    /* Id canônico da versão pendente, por prioridade de sinal, para
       o "depois" dispensar exatamente esta versão e nenhuma outra. */
    let id=null;
    if(buildDiffers)id=remoteBuild;
    else if(indexDiffers)id=`idx-${indexHash}`;
    else if(swDiffers)id=`sw-${shortHash(swText)}`;
    else if(changedAssets.length)id=`asset-${shortHash(changedAssets.join(','))}`;

    document.documentElement.dataset.avessoUpdateCheck=new Date().toISOString();
    if(id){
      showUpdate(id);
    }else if(pendingId&&pendingId!=='service-worker'){
      /* Remoto voltou a ser o que está rodando (ex.: rollback). */
      hideUpdate();
      document.documentElement.dataset.avessoUpdate='current';
    }else{
      document.documentElement.dataset.avessoUpdate=
        dismissedBuild()&&dismissedBuild()===pendingId?'dismissed':'current';
      /* Dispensou uma versão que já não é a remota: limpa o registro
         para não mascarar um build futuro com o mesmo id. */
      if(remoteBuild&&remoteBuild===currentBuild()&&dismissedBuild()){
        try{localStorage.removeItem(DISMISSED_KEY);}catch{}
      }
    }
    return pendingId;
  })();
  try{return await checkInFlight;}
  finally{checkInFlight=null;}
}

function bindReleaseEvents(){
  window.addEventListener('avesso:update-ready',()=>{
    showUpdate(pendingId||'service-worker');
  });
  navigator.serviceWorker?.addEventListener('controllerchange',()=>{
    if(hadController&&!reloading)showUpdate(pendingId||'service-worker');
    hadController=true;
  });
}

async function ensureWorkerRegistration(){
  if(!('serviceWorker' in navigator))return null;
  if(registration)return registration;
  try{
    const scope=new URL('./',import.meta.url).pathname;
    registration=await navigator.serviceWorker.getRegistration(scope);
    if(!registration){
      registration=await navigator.serviceWorker.register(
        new URL('sw.js',import.meta.url).href,
        {scope,updateViaCache:'none'}
      );
    }
    return registration;
  }catch{return null;}
}

function startUpdateWatch(){
  ensureWorkerRegistration();
  /* Primeira verificação logo no load: pega página servida de cache
     velho depois de um deploy (sinais 1 e 2) e captura os baselines
     (sinal 3) enquanto a página ainda é a versão corrente. */
  window.setTimeout(()=>checkForUpdates({force:true}),800);
  window.setInterval(()=>checkForUpdates(),UPDATE_CHECK_MS);
  window.addEventListener('online',()=>checkForUpdates(),{passive:true});
  window.addEventListener('focus',()=>checkForUpdates(),{passive:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')checkForUpdates();
  });
}

function boot(){
  ensureReleaseStyles();
  armUpdateSound();
  bindReleaseEvents();
  startUpdateWatch();
  document.documentElement.dataset.avessoReleaseController=RELEASE_CONTROLLER_VERSION;
  /* Gancho público: forçar verificação (console/testes) sem esperar
     o ciclo de 5 min. Retorna o id da versão pendente ou null. */
  window.avessoCheckForUpdates=()=>checkForUpdates({force:true});
}

boot();
