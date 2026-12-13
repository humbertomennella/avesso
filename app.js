import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';
import { AVESSO_GIFS } from './gif-library.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    // Várias abas abertas disputando o lock de auth travavam sessão e
    // consultas no celular. Teto curto: se o lock não vier, a operação
    // falha rápido e os fallbacks/timeouts do feed assumem.
    lockAcquireTimeout: 3000
  }
});
// O script anti-flash do index.html esconde a tela inicial antes da
// primeira pintura quando há sessão salva; esta marca diz a ele que o
// app subiu, para o temporizador de segurança não reexibir a landing.
document.documentElement.dataset.avessoBoot='1';
const SITE_URL = new URL('./', import.meta.url).href;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const state = { session:null, profile:null, isAdmin:false, adminRole:null, adminSnapshot:null, staffSection:'overview', staffInternalChannel:null, staffDirectory:{}, staffByHandle:{}, customAssets:[], customAssetBySlug:{}, customEmoticons:[], suspended:false, suspension:null, siteSettings:null, recipient:null, mode:'signup', tab:'feed', viewVersion:0, postImageFile:null, postGifUrl:'', postMediaFile:null, publicProfileId:null, plazaChannel:null, directChannel:null, directChannelStatus:'CLOSED', directReconnectTimer:null, directPollTimer:null, directWatchStartedAt:null, directSeenIds:new Set(), directAttachmentUrlCache:{}, directPeerId:null, chatWindowOpen:false, chatWindowMinimized:false, chatGeometry:null, chatMaximized:false, chatRestoreGeometry:null, presenceTimer:null, presenceWatchTimer:null, lastPresenceActivityAt:0, friendPresence:{}, friendPresenceReady:false, mutedPeers:{}, blockedPeers:{}, pendingAttentionPeerId:null, notificationPermissionArmed:false, notificationRegistration:null, wallpaperTarget:'profile', socialNotificationQueue:[], socialNotificationBusy:false, audioCtx:null, voiceRecorder:null, voiceStream:null, voiceChunks:[], voiceStartedAt:0, voiceTimer:null, voicePeerId:null, voiceHoldActive:false, voicePendingStart:false, storyChannel:null, storyBusy:false, storyTimer:null, storySequence:[], storyCurrentId:null, storyCameraStream:null, storyCameraFacing:'user', storyCameraRecorder:null, storyCameraChunks:[], storyCameraRecording:false, storyCapturedFile:null, storyPreviewUrl:'', storyRecordStopTimer:null, cornerMusicProfileId:null, cornerMusicGestureHandler:null, cornerMusicLocallyPaused:false, publicCornerMusicProfile:null, nowPlayingPushTimer:null, lastNowPlayingSignature:'', presenceBridgeSeen:false, presenceBridgeVersion:'', presenceBridgeWarned:false, browserContextBridgeSeen:false, onlineDockCollapsed:false, incomingMessagePulseTimer:null, onlineNoticeAt:{},plazaSeenAt:{}, dmLongPressTimer:null, feedLoadedPosts:[], feedCursor:null, feedHasMore:true, feedLoadingMore:false, directHistoryCursor:null, directHistoryHasMore:false, typingTimer:null, typingPeerId:null, replyingTo:null, editingMessage:null, albumPreloaded:{}, albumUrlCache:{}, albumDataCache:{}, world:{preferences:null,settings:null,characters:{},charactersById:{},dialogues:[],idleTimer:null,encounterTimer:null,towerTimer:null,lastInteractionId:null,lastReactiveAt:0,lastAqueleAt:0,lastAqueleKey:'',pendingAquele:null,lastNotificationAt:0,recentNotificationKeys:[],notificationQueue:[],notificationBusy:false}, userInventory:[], inventoryCatalog:{}, sawInitialSession:false };

function toast(message){
  const el=$('#toast');
  if(!el)return;
  el.setAttribute('aria-live','polite');
  el.setAttribute('aria-atomic','true');
  el.textContent=message;
  el.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer=setTimeout(()=>el.classList.remove('show'),2600);
}

let connectionBannerTimer=null;
// Saúde por canal: vários canais realtime dividem o banner. Um canal
// fechado de propósito (sair da Praça, logout) não é "rede instável";
// a faixa só aparece se algum canal desejado estiver realmente fora.
const connectionSources=new Map();
function clearConnectionSource(source){
  if(!connectionSources.delete(source))return;
  if(![...connectionSources.values()].includes(false)&&navigator.onLine)setConnectionHealth('online');
}
function ensureConnectionBanner(){
  let banner=$('#connection-status-banner');
  if(banner)return banner;
  banner=document.createElement('div');
  banner.id='connection-status-banner';
  banner.className='connection-status-banner hidden';
  banner.setAttribute('role','status');
  banner.setAttribute('aria-live','polite');
  banner.setAttribute('aria-atomic','true');
  document.body.appendChild(banner);
  return banner;
}
function setConnectionHealth(mode='online',message='',source=null){
  if(source){
    if(mode==='online')connectionSources.set(source,true);
    else if(mode==='reconnecting')connectionSources.set(source,false);
    if(mode==='online'&&[...connectionSources.values()].includes(false))mode='reconnecting';
  }
  const banner=ensureConnectionBanner();
  clearTimeout(connectionBannerTimer);
  document.body.dataset.networkState=mode;
  banner.className='connection-status-banner '+mode;
  const labels={
    offline:'SEM REDE // você está offline. O que já carregou continua aqui.',
    reconnecting:'REDE INSTÁVEL // realtime reconectando...',
    syncing:'CONEXÃO RESTAURADA // sincronizando mudanças...',
    online:'CONEXÃO OK'
  };
  banner.textContent=message||labels[mode]||labels.online;
  banner.classList.toggle('hidden',mode==='online');
  if(mode==='syncing'){
    connectionBannerTimer=setTimeout(()=>{
      if(navigator.onLine)setConnectionHealth('online');
    },1800);
  }
}
window.addEventListener('offline',()=>setConnectionHealth('offline'));
window.addEventListener('online',()=>{
  setConnectionHealth('syncing');
  if(typeof scheduleFeedRefresh==='function')scheduleFeedRefresh(80);
  if(typeof pollDirectInbox==='function')pollDirectInbox();
});

function ensureUpdateBanner(){
  let banner=$('#app-update-banner');
  if(banner)return banner;
  banner=document.createElement('div');
  banner.id='app-update-banner';
  banner.className='app-update-banner hidden';
  banner.setAttribute('role','status');
  banner.setAttribute('aria-live','polite');
  banner.innerHTML='<span><b>NOVA VERSÃO // AVESSO atualizado</b><small>Recarregue para usar os arquivos novos sem misturar versões.</small></span><button type="button" data-app-update-reload>atualizar agora</button><button type="button" data-app-update-later aria-label="Fechar">×</button>';
  document.body.appendChild(banner);
  banner.querySelector('[data-app-update-reload]').onclick=()=>location.reload();
  banner.querySelector('[data-app-update-later]').onclick=()=>banner.classList.add('hidden');
  return banner;
}
function showUpdateReady(){
  const banner=ensureUpdateBanner();
  banner.classList.remove('hidden');
}
window.addEventListener('avesso:update-ready',showUpdateReady);


function initials(name='?'){ return name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase(); }
function ago(date){ const s=Math.floor((Date.now()-new Date(date))/1000); if(s<60)return'agora'; if(s<3600)return`${Math.floor(s/60)}min`; if(s<86400)return`${Math.floor(s/3600)}h`; return`${Math.floor(s/86400)}d`; }
function escapeHtml(value=''){ const d=document.createElement('div'); d.textContent=value; return d.innerHTML; }
function escapeAttr(value=''){return String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll("'",'&#39;').replaceAll('<','&lt;').replaceAll('>','&gt;');}
// Busca (PostgREST/LIKE): o termo do usuário é texto literal, nunca sintaxe.
// escapeLikePattern neutraliza os curingas do LIKE (\, %, _) para o
// .ilike(coluna, padrao). escapePostgrestOrLike faz o mesmo e ainda escapa
// barra e aspas para o valor ir entre aspas duplas dentro do .or(...):
// sem isso, ,() do termo quebram/esticam o filtro (separadores do PostgREST)
// e %_ viram curinga. Ordem importa: primeiro o LIKE, depois dobrar as
// barras para o parser do PostgREST devolver o padrao LIKE intacto.
function escapeLikePattern(value=''){return String(value).replace(/[\\%_]/g,'\\$&');}
function escapePostgrestOrLike(value=''){return escapeLikePattern(value).replace(/[\\"]/g,'\\$&');}

function isRateLimitError(error){
  return Boolean(error&&(
    error.code==='P0001'||
    /rate_limit_exceeded/i.test(String(error.message||''))||
    /espere um pouco/i.test(String(error.hint||''))
  ));
}
function rateLimitToast(error,fallback){
  return toast(isRateLimitError(error)
    ?'Muitas ações em pouco tempo. Espere um pouco e tente novamente.'
    :fallback);
}


function openCompatDialog(dialog){
  if(!dialog)return false;
  if(dialog.open)return true;
  try{
    if(typeof dialog.showModal==='function'){
      dialog.showModal();
      return true;
    }
  }catch{}
  dialog.setAttribute('open','');
  dialog.classList.add('dialog-fallback-open');
  document.body.classList.add('dialog-fallback-lock');
  return true;
}
function closeCompatDialog(dialog){
  if(!dialog)return;
  const fallback=dialog.classList.contains('dialog-fallback-open');
  if(fallback){
    const wasOpen=dialog.hasAttribute('open')||dialog.open;
    dialog.removeAttribute('open');
    dialog.classList.remove('dialog-fallback-open');
    if(!document.querySelector('dialog.dialog-fallback-open'))document.body.classList.remove('dialog-fallback-lock');
    if(wasOpen)dialog.dispatchEvent(new Event('close'));
    return;
  }
  if(typeof dialog.close==='function'){
    try{dialog.close();return;}catch{}
  }
  const wasOpen=dialog.hasAttribute('open')||dialog.open;
  dialog.removeAttribute('open');
  if(wasOpen)dialog.dispatchEvent(new Event('close'));
}
// Confirmação no diálogo do próprio AVESSO (mesmo padrão do
// chaos-confirm-dialog): o confirm() nativo é dispensado por
// automação e pode ser suprimido pelo navegador após repetidos —
// aí o clique em "apagar" não mostra nada e parece morto.
let avessoConfirmResolve=null;
function settleAvessoConfirm(value){
  const resolve=avessoConfirmResolve;
  avessoConfirmResolve=null;
  closeCompatDialog($('#avesso-confirm-dialog'));
  if(resolve)resolve(value);
}
function confirmDialog({code='CONFIRMAR // SEM VOLTA',title='Confirmar?',message='',confirmLabel='confirmar'}={}){
  const dialog=$('#avesso-confirm-dialog');
  if(!dialog)return Promise.resolve(false);
  if(avessoConfirmResolve)settleAvessoConfirm(false);
  dialog.querySelector('[data-confirm-code]').textContent=code;
  dialog.querySelector('[data-confirm-title]').textContent=title;
  dialog.querySelector('[data-confirm-message]').textContent=message;
  dialog.querySelector('[data-confirm-yes]').textContent=confirmLabel;
  return new Promise(resolve=>{
    avessoConfirmResolve=resolve;
    openCompatDialog(dialog);
    dialog.querySelector('[data-confirm-no]')?.focus();
  });
}
(()=>{
  const dialog=$('#avesso-confirm-dialog');
  if(!dialog||dialog.dataset.bound)return;
  dialog.dataset.bound='1';
  dialog.querySelector('[data-confirm-yes]')?.addEventListener('click',()=>settleAvessoConfirm(true));
  dialog.querySelector('[data-confirm-no]')?.addEventListener('click',()=>settleAvessoConfirm(false));
  dialog.querySelector('.avesso-confirm-close')?.addEventListener('click',()=>settleAvessoConfirm(false));
  dialog.addEventListener('cancel',e=>{e.preventDefault();settleAvessoConfirm(false);});
  dialog.addEventListener('click',e=>{if(e.target===dialog)settleAvessoConfirm(false);});
})();
async function decodeImageForCanvas(file){
  if(typeof createImageBitmap==='function'){
    const bitmap=await createImageBitmap(file);
    return {source:bitmap,width:bitmap.width,height:bitmap.height,close:()=>bitmap.close?.()};
  }
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();
    image.decoding='async';
    const loaded=new Promise((resolve,reject)=>{
      image.onload=()=>resolve();
      image.onerror=()=>reject(new Error('image decode failed'));
    });
    image.src=url;
    if(typeof image.decode==='function'){
      try{await image.decode();}catch{await loaded;}
    }else await loaded;
    return {source:image,width:image.naturalWidth||image.width,height:image.naturalHeight||image.height,close:()=>URL.revokeObjectURL(url)};
  }catch(error){
    URL.revokeObjectURL(url);
    throw error;
  }
}

const clientErrorRecent=new Map();
let clientErrorWindowStartedAt=0;
let clientErrorWindowCount=0;
function clientErrorKey(message,metadata={}){
  return [
    String(message||'erro desconhecido').slice(0,240),
    String(metadata?.filename||metadata?.type||''),
    String(metadata?.lineno||''),
    String(state.tab||'')
  ].join('|').toLowerCase();
}
function clientErrorAllowed(key){
  const now=Date.now();
  if(!clientErrorWindowStartedAt||now-clientErrorWindowStartedAt>5*60*1000){
    clientErrorWindowStartedAt=now;
    clientErrorWindowCount=0;
  }
  const seenAt=clientErrorRecent.get(key)||0;
  if(now-seenAt<30000)return false;
  if(clientErrorWindowCount>=10)return false;
  clientErrorRecent.set(key,now);
  clientErrorWindowCount+=1;
  if(clientErrorRecent.size>60){
    for(const [entry,at] of clientErrorRecent){
      if(now-at>10*60*1000)clientErrorRecent.delete(entry);
    }
  }
  return true;
}
async function logClientError(message,metadata={}){
  try{
    if(!state.session?.user?.id||!navigator.onLine)return;
    const key=clientErrorKey(message,metadata);
    if(!clientErrorAllowed(key))return;
    await supabase.from('client_error_logs').insert({
      user_id:state.session.user.id,
      message:String(message||'erro desconhecido').slice(0,1000),
      source:'web',
      route:location.hash||state.tab||'',
      user_agent:String(navigator.userAgent||'').slice(0,500),
      metadata
    });
  }catch{}
}
window.addEventListener('error',e=>logClientError(e.message||'window.error',{filename:e.filename||'',lineno:e.lineno||0,colno:e.colno||0}));
window.addEventListener('unhandledrejection',e=>logClientError(String(e.reason?.message||e.reason||'unhandled rejection'),{type:'unhandledrejection'}));

async function compressImageFile(file,{maxEdge=1600,quality=.82,minBytes=550*1024}={}){
  if(!file||!/^image\/(jpeg|png|webp)$/i.test(file.type||'')||file.size<minBytes)return file;
  try{
    const decoded=await decodeImageForCanvas(file);
    const scale=Math.min(1,maxEdge/Math.max(decoded.width,decoded.height));
    const width=Math.max(1,Math.round(decoded.width*scale));
    const height=Math.max(1,Math.round(decoded.height*scale));
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    if(!ctx){decoded.close?.();return file;}
    ctx.drawImage(decoded.source,0,0,width,height);
    decoded.close?.();
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
    if(!blob||blob.size>=file.size)return file;
    const name=(file.name||'imagem').replace(/\.[^.]+$/,'')+'.webp';
    return new File([blob],name,{type:'image/webp',lastModified:Date.now()});
  }catch{return file;}
}
function isFeedTab(tab=state.tab){ return ['feed','quiet','sent'].includes(tab); }
function bumpView(){ state.viewVersion+=1; return state.viewVersion; }
function feedCacheKey(tab=state.tab){
  return `avesso_feed_cache_v1:${state.profile?.id||'anon'}:${tab}`;
}
function saveFeedCache(tab,posts,threadData){
  try{
    const payload={savedAt:Date.now(),posts:(posts||[]).slice(0,40),threadData};
    localStorage.setItem(feedCacheKey(tab),JSON.stringify(payload));
  }catch{}
}
function readFeedCache(tab){
  try{
    const value=JSON.parse(localStorage.getItem(feedCacheKey(tab))||'null');
    if(!value?.posts||Date.now()-Number(value.savedAt||0)>24*60*60*1000)return null;
    return value;
  }catch{return null;}
}
const AVATAR_OPTIONS=[
  ['Humano 01','assets/avatars/humano-01.svg','humano'],['Humano 02','assets/avatars/humano-02.svg','humano'],['Humano 03','assets/avatars/humano-03.svg','humano'],
  ['Humana 01','assets/avatars/humana-01.svg','humana'],['Humana 02','assets/avatars/humana-02.svg','humana'],['Humana 03','assets/avatars/humana-03.svg','humana'],
  ['Robô 01','assets/avatars/robo-01.svg','robo'],['Robô 02','assets/avatars/robo-02.svg','robo'],['Robô 03','assets/avatars/robo-03.svg','robo'],
  ['Mago AVESSO','assets/avatars/mago-avesso.webp','mago'],
  ['Guerreiro AVESSO','assets/avatars/guerreiro-avesso.webp','guerreiro'],
  ['Paladina AVESSO','assets/avatars/paladina-avesso.webp','paladina'],
  ['Ladrão AVESSO','assets/avatars/ladrao-avesso.webp','ladrao'],
  ['Barda AVESSO','assets/avatars/barda-avesso.webp','barda'],
  ['Elfa AVESSO','assets/avatars/elfa-avesso.webp','elfa'],
  ['Orc AVESSO','assets/avatars/orc-avesso.webp','orc'],
  ['Robô CRT','assets/avatars/robo-crt-avesso.webp','robo'],
  ['Ciborgue AVESSO','assets/avatars/ciborgue-avesso.webp','ciborgue'],
  ['Entidade AVESSO','assets/avatars/entidade-avesso.webp','entidade'],
  ['Anão AVESSO','assets/avatars/anao-avesso.webp','anao'],
  ['Alienígena AVESSO','assets/avatars/alienigena-avesso.webp','alienigena'],
  ['Lich AVESSO','assets/avatars/lich-avesso.webp','lich'],
  ['Engenheira AVESSO','assets/avatars/engenheira-avesso.webp','engenheira'],
  ['Robô AVESSO','assets/avatars/robo-avesso.webp','robo']
];
const WALLPAPER_OPTIONS=[
  ['cidade-56k','Cidade 56K','conectando desde 1998'],
  ['praça-3am','Praça 03:00','ninguém disse que ia embora'],
  ['torre-kpi','Torre KPI','+999% de nada'],
  ['arquivo-morto','Arquivo Morto','você não apagou. só esqueceu'],
  ['jardim-glitch','Jardim Glitch','natureza.exe respondendo'],
  ['servidor-submerso','Servidor Submerso','ping: 20000 anos'],
  ['terapia-do-algoritmo','Terapia do Algoritmo','e como isso fez você clicar?'],
  ['erro-bonito','Erro Bonito','falha crítica, esteticamente agradável'],
  ['lua-de-cache','Lua de Cache','última atualização: talvez'],
  ['humano-nao-encontrado','Humano Não Encontrado','http 418 // continue tentando']
];
const ACID_REACTIONS=[
  ['infelizmente_gostei','♥','infelizmente gostei'],
  ['isso_prestou','✓','isso prestou'],
  ['salvaria_disquete','▣','salvaria em disquete'],
  ['modem_aprovou','⌁','meu modem aprovou'],
  ['humano_detectado','◉','humano detectado'],
  ['li_me_arrependi','↩','li e me arrependi'],
  ['infelizmente_concordo','≋','infelizmente eu concordo'],
  ['pane_mas_gostei','⚡','deu pane, mas gostei']
];
const AVESSO_EMOTICONS=[
  '☻','☺','ಠ_ಠ','¬_¬','(ง •̀_•́)ง','¯\\_(ツ)_/¯','(╯°□°）╯︵ ┻━┻','┬─┬ ノ( ゜-゜ノ)',
  '[404]','[56K]','[AFK]','[PING?]','[ERRO HUMANO]','<3.exe','...','?!','⚡','⌁','◉','◌','▣','✦',
  '👀','🤨','🫠','🙃','😂','😅','☕','⚠️','🖥️','💾','📟','📼','🌀','🫥','🔥','❤️','🐈','⌛'
];
const STORY_REACTIONS=[
  ['curti','♥','curti sem querer'],
  ['vi','◉','vi. infelizmente'],
  ['modem','⌁','meu modem aprovou'],
  ['pane','⚡','deu pane'],
  ['quatro_zero_quatro','404','isso merece um 404']
];
// Emoticons oficiais (grades do Humberto): sprite em
// emoticons-oficiais.css, codigo estavel :av-<slug>: nas mensagens.
const AVESSO_OFFICIAL_EMOTICONS='sorriso gargalhada neutro caveira coracao coracao-partido fogo joinha negativo olhos palhaco alien robo fantasma cem coco nerd oculos-escuros raiva cabeca-explodindo pensando suplicante suor-rindo facepalm sono festa estrela-olhos vomito dinheiro raio alerta bug disquete computador cafe sem-nex silencio revirando-olhos de-cabeca derretendo continencia invisivel boca-costurada anjo diabo gato doge sapo-cafe check x brilho estrela lua sol ampulheta cadeado chave megafone antena bateria circulo quadrado faisca olhos-2 desconfiado derretendo-2 de-cabeca-2 gargalhada-2 suor-rindo-2 cafe-2 alerta-2 computador-2 disquete-2 contador fita espiral invisivel-2 fogo-2 coracao-2 cachorro'.split(' ');
function officialEmoticonHtml(slug){
  const i=AVESSO_OFFICIAL_EMOTICONS.indexOf(slug); if(i<0)return '';
  const x=(i%10)/9*100,y=Math.floor(i/10)/7*100;
  return '<span class="av-emo" role="img" aria-label=":'+'av-'+slug+':" title=":'+'av-'+slug+':" style="background-position:'+x+'% '+y+'%"></span>';
}
function avessoEmoticonButtons(attribute='data-emoticon-value'){
  const official=AVESSO_OFFICIAL_EMOTICONS.map(slug=>`<button type="button" class="av-emo-choice" ${attribute}=":av-${slug}:" data-av-emo-name="${slug} ${slug.replace(/-/g,' ')}" title=":av-${slug}:">${officialEmoticonHtml(slug)}</button>`).join('');
  const native=AVESSO_EMOTICONS.map(value=>`<button type="button" ${attribute}="${escapeAttr(value)}" data-av-emo-name="${escapeAttr(value)}" title="inserir ${escapeAttr(value)}">${escapeHtml(value)}</button>`).join('');
  const custom=(state.customEmoticons||[]).map(item=>`<button type="button" class="custom-emoticon-choice" ${attribute}="${escapeAttr(item.token)}" data-av-emo-name="${escapeAttr(item.name+' '+item.token)}" title="${escapeAttr(item.name)}"><img src="${escapeAttr(item.url)}" alt="${escapeAttr(item.token)}"></button>`).join('');
  if(!document.documentElement.dataset.avessoEmoticonSearch){
    document.documentElement.dataset.avessoEmoticonSearch='1';
    document.addEventListener('input',e=>{
      const input=e.target.closest?.('.av-emo-search'); if(!input)return;
      const palette=input.closest('.feed-emoticon-palette,.dm-emoticon-grid,.dm-emoticon-palette'); if(!palette)return;
      const norm=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[:_-]+/g,' ').trim();
      const q=norm(input.value); let shown=0;
      palette.querySelectorAll('.av-emo-grid > button').forEach(b=>{
        const hit=!q||norm((b.dataset.avEmoName||'')+' '+(b.title||'')).includes(q);
        b.classList.toggle('av-emo-hidden',!hit); if(hit)shown++;
      });
      const count=palette.querySelector('.av-emo-count');
      if(count)count.textContent=q?shown+' encontrado'+(shown===1?'':'s'):'80 oficiais · role ↓';
    });
    document.addEventListener('click',e=>{ if(e.target.closest?.('.av-emo-search'))e.stopPropagation(); },true);
  }
  return `<div class="av-emo-search-row"><input type="search" class="av-emo-search" placeholder="buscar avessícone…" aria-label="Buscar avessícone" autocomplete="off"><span class="av-emo-count">80 oficiais · role ↓</span></div><div class="av-emo-grid" role="listbox" aria-label="Avessícones oficiais">${official}${native}${custom}</div>`;
}
function renderEmoticonText(value=''){
  let html=escapeHtml(value);
  html=html.replace(/:av-([a-z0-9-]+):/g,(m,slug)=>officialEmoticonHtml(slug)||m);
  for(const item of state.customEmoticons||[]){
    const token=escapeHtml(item.token);
    html=html.split(token).join('<img class="inline-custom-emoticon" src="'+escapeAttr(item.url)+'" alt="'+escapeAttr(item.token)+'" title="'+escapeAttr(item.name)+'">');
  }
  return html;
}
// Avessícones (PR D, 11/12): um caminho só para abrir/fechar as
// três paletas (compositor principal, resposta e story) — fecha as
// outras, mantém aria-expanded honesto no botão e liga o Escape.
// A posição no mobile é CSS (mobile-ux.css): folha fixa acima da
// barra inferior. Antes, a regra .reply-emoticon-row
// .feed-emoticon-palette{top:100%} (0,2,0) vencia a regra mobile
// (0,1,0) e a paleta de resposta abria fora da viewport — o botão
// parecia morto. DM tem janela própria e não passa por aqui.
function syncEmoticonToggle(button,palette){
  if(!button||!palette)return;
  button.setAttribute('aria-haspopup','true');
  button.setAttribute('aria-expanded',String(!palette.classList.contains('hidden')));
  if(palette.id)button.setAttribute('aria-controls',palette.id);
}
function closeFeedEmoticonPalettes(except=null){
  $$('.feed-emoticon-palette').forEach(palette=>{
    if(palette===except)return;
    if(palette.classList.contains('hidden'))return;
    palette.classList.add('hidden');
    const button=palette.id?document.querySelector('[aria-controls="'+palette.id+'"]'):null;
    if(button&&button.getAttribute('aria-expanded')!=='false')button.setAttribute('aria-expanded','false');
  });
}
function toggleFeedEmoticonPalette(button,palette){
  if(!palette)return;
  const opening=palette.classList.contains('hidden');
  // Paleta preguiçosa: 119 botões por post no render do feed eram
  // ~2.400 nós extras (20 posts) recriados a cada refresh — custo
  // de layout/paint que saturava o celular. Preenche só ao abrir.
  if(opening&&!palette.children.length){
    const attr=palette.hasAttribute('data-reply-emoticon-palette')?'data-reply-emoticon':palette.id==='story-comment-palette'?'data-story-comment-emoticon':'data-post-emoticon';
    palette.innerHTML=avessoEmoticonButtons(attr);
  }
  closeFeedEmoticonPalettes(opening?palette:null);
  palette.classList.toggle('hidden',!opening);
  syncEmoticonToggle(button,palette);
}
function setupFeedEmoticons(){
  const palette=$('#post-emoticon-palette');
  if(!palette)return;
  palette.innerHTML=avessoEmoticonButtons('data-post-emoticon');
  const toggle=$('#post-emoticons');
  syncEmoticonToggle(toggle,palette);
  toggle?.addEventListener('click',e=>{e.stopPropagation();toggleFeedEmoticonPalette(toggle,palette);});
  if(!document.documentElement.dataset.avessoEmoticonDelegation){
    document.documentElement.dataset.avessoEmoticonDelegation='1';
    // Delegação única para resposta e story: as paletas são
    // recriadas a cada render do feed/story, então ligar handler
    // por render era frágil (e o botão de resposta, sem handler
    // no markup novo, parecia morto). Aqui o clique sempre acha
    // o botão/paleta atuais, com aria-expanded sincronizado.
    document.addEventListener('click',e=>{
      const replyToggle=e.target.closest?.('[data-reply-emoticons]');
      if(replyToggle){
        e.stopPropagation();
        toggleFeedEmoticonPalette(replyToggle,document.querySelector('[data-reply-emoticon-palette="'+replyToggle.dataset.replyEmoticons+'"]'));
        return;
      }
      const replyChoice=e.target.closest?.('[data-reply-emoticon]');
      if(replyChoice){
        const box=replyChoice.closest('[data-reply-box]'),input=box?.querySelector('textarea');
        if(input){input.value+=`${input.value?' ':''}${replyChoice.dataset.replyEmoticon}`;input.focus();}
        return;
      }
      const storyToggle=e.target.closest?.('#story-comment-emoticons');
      if(storyToggle){
        e.stopPropagation();
        toggleFeedEmoticonPalette(storyToggle,$('#story-comment-palette'));
        return;
      }
      const storyChoice=e.target.closest?.('[data-story-comment-emoticon]');
      if(storyChoice){
        const input=$('#story-comment-body');
        if(input){input.value+=`${input.value?' ':''}${storyChoice.dataset.storyCommentEmoticon}`;input.focus();}
      }
    });
  }
  if(!document.documentElement.dataset.avessoEmoticonEscape){
    document.documentElement.dataset.avessoEmoticonEscape='1';
    // Captura: com paleta aberta, Escape fecha SÓ a paleta — não o
    // viewer de story nem outro diálogo atrás dela.
    document.addEventListener('keydown',e=>{
      if(e.key!=='Escape')return;
      if(!document.querySelector('.feed-emoticon-palette:not(.hidden)'))return;
      e.preventDefault();
      e.stopPropagation();
      closeFeedEmoticonPalettes();
    },true);
  }
  palette.querySelectorAll('[data-post-emoticon]').forEach(b=>b.onclick=()=>{
    const input=$('#post-body'); if(!input)return;
    input.value+=`${input.value?' ':''}${b.dataset.postEmoticon}`;
    input.dispatchEvent(new Event('input')); input.focus();
  });
}
const CHAT_THEMES=[
  ['bbs_cyan','BBS Ciano','#22d9ee'],
  ['phosphor_green','Fósforo Verde','#74ff4b'],
  ['dos_amber','DOS Âmbar','#ffbf3f'],
  ['arcade_violet','Arcade Violeta','#9b7cff'],
  ['error_coral','Erro Coral','#ff6257'],
  ['acid_terminal','Terminal Ácido','#d8ff3e'],
  ['janela_95','Janela 95','#8aa8b0'],
  ['midnight_modem','Modem Noturno','#4268a8'],
  ['magenta_crt','CRT Magenta','#ff59d6'],
  ['graphite_dos','Grafite DOS','#7b8588'],
  ['win95_future','Windows 95½','#00a7a7'],
  ['icq_neon','ICQ Neon','#8cff3f'],
  ['winamp_2026','Winamp 2026','#ffb000'],
  ['msn_classic','MSN Messenger 7.5','#62a9e8'],
  ['crt_void','CRT Vazio','#75ff91'],
  ['arcade_os','Arcade OS','#ff4fd8']
];
const CHAT_WALLPAPERS=[['none','Sem fundo','o vazio também é um layout'],...WALLPAPER_OPTIONS];
function chatThemeClass(theme=state.profile?.chat_theme||'bbs_cyan'){
  return CHAT_THEMES.some(x=>x[0]===theme)?`theme-${theme}`:'theme-bbs_cyan';
}
function chatWallpaperCss(slug=state.profile?.chat_wallpaper||'none'){
  return CHAT_WALLPAPERS.some(x=>x[0]===slug)&&slug!=='none'?`url("${wallpaperUrl(slug)}")`:'none';
}
function wallpaperUrl(slug){const custom=state.customAssetBySlug?.['wallpaper:'+slug];return custom?adminAssetPublicUrl(custom.storage_path):`assets/wallpapers/${slug||'cidade-56k'}.webp`;}
function applyAppWallpaper(){
  const useProfileWallpaper=state.tab==='profile';
  const slug=(useProfileWallpaper?state.profile?.profile_wallpaper:state.profile?.app_wallpaper)||'cidade-56k';
  document.documentElement.style.setProperty('--avesso-app-wallpaper',`url("${wallpaperUrl(slug)}")`);
  document.documentElement.dataset.wallpaperSurface=useProfileWallpaper?'profile':'app';
  document.body.classList.add('avesso-app-active');
}

function adminCrownHtml(extraClass=''){
  return '<span class="admin-crown-pixel '+escapeAttr(extraClass)+'" title="Administrador do AVESSO" aria-label="Administrador"><i></i></span>';
}

function staffRoleLabel(role=''){
  return {moderator:'Moderador',senior_admin:'Administrador-Sênior',owner:'Administrador Geral'}[role]||'';
}
function adminAssetPublicUrl(path=''){
  return path?supabase.storage.from('avesso-admin-assets').getPublicUrl(path).data.publicUrl:'';
}
function identityNameHtml(userId,name,extraClass=''){
  const role=state.staffDirectory?.[userId]?.role||'';
  const crown=role==='owner'?adminCrownHtml('identity-owner-crown'):'';
  const staff=role&&role!=='owner'?'<span class="identity-staff-role '+escapeAttr(role)+'" title="'+escapeAttr(staffRoleLabel(role))+'">'+escapeHtml(role==='moderator'?'MOD':'SR')+'</span>':'';
  return '<span class="identity-name '+escapeAttr(extraClass)+'">'+escapeHtml(name||'alguém')+crown+staff+'</span>';
}
function hydrateCustomAssets(){
  state.customAssetBySlug={};
  state.customEmoticons=[];
  for(const asset of state.customAssets||[]){
    const key=asset.asset_type+':'+asset.slug;
    state.customAssetBySlug[key]=asset;
    const url=adminAssetPublicUrl(asset.storage_path);
    if(asset.asset_type==='wallpaper'&&!WALLPAPER_OPTIONS.some(x=>x[0]===asset.slug)){
      WALLPAPER_OPTIONS.push([asset.slug,asset.name,'arquivo do administrador']);
      CHAT_WALLPAPERS.push([asset.slug,asset.name,'arquivo do administrador']);
    }
    if(asset.asset_type==='avatar'&&!AVATAR_OPTIONS.some(x=>x[1]===url))AVATAR_OPTIONS.push([asset.name,url,'admin']);
    if(asset.asset_type==='emoticon')state.customEmoticons.push({...asset,url,token:asset.shortcode?.trim()||(':'+asset.slug+':')});
  }
}
async function loadIdentityRegistry(){
  const [staffRes,assetRes]=await Promise.all([
    supabase.rpc('staff_directory_public'),
    supabase.from('admin_assets').select('id,asset_type,name,slug,storage_path,mime_type,shortcode,meta,active').eq('active',true)
  ]);
  const staff=Array.isArray(staffRes.data)?staffRes.data:[];
  state.staffDirectory=Object.fromEntries(staff.map(x=>[x.user_id,x]));
  state.staffByHandle=Object.fromEntries(staff.map(x=>[x.handle,x]));
  state.customAssets=assetRes.data||[];
  hydrateCustomAssets();
}
async function loadSiteOverrides(){
  const {data}=await supabase.from('site_overrides').select('*').eq('enabled',true).order('sort_order',{ascending:true});
  for(const row of data||[]){
    let nodes=[];
    try{nodes=[...document.querySelectorAll(row.selector)];}catch{continue;}
    for(const el of nodes){
      if(row.action==='text')el.textContent=row.value;
      else if(row.action==='src'&&'src' in el)el.src=row.value;
      else if(row.action==='alt'&&'alt' in el)el.alt=row.value;
      else if(row.action==='hide')el.classList.add('cms-hidden');
      else if(row.action==='show')el.classList.remove('cms-hidden');
      else if(row.action==='append_text')el.append(document.createTextNode(row.value));
      else if(row.action==='prepend_text')el.prepend(document.createTextNode(row.value));
      else if(row.action==='background_image')el.style.backgroundImage='url("'+String(row.value).replaceAll('"','%22')+'")';
    }
  }
}
async function loadStaffNotifications(){
  if(!state.profile?.id)return;
  const {data}=await supabase.from('user_staff_notifications').select('id,title,body,severity,created_at').eq('user_id',state.profile.id).is('read_at',null).order('created_at',{ascending:true}).limit(20);
  for(const row of data||[]){
    socialNotify({title:row.title,body:row.body,kind:'staff',sound:row.severity==='critico',target:{type:'tab',id:'admin'}});
    await supabase.from('user_staff_notifications').update({read_at:new Date().toISOString()}).eq('id',row.id).eq('user_id',state.profile.id);
  }
}
function applySiteSettings(settings=state.siteSettings||{}){
  if(!settings)return;
  const root=document.documentElement;
  const vars={
    '--bg':settings.color_bg,'--panel':settings.color_panel,'--panel2':settings.color_panel2,
    '--ink':settings.color_ink,'--muted':settings.color_muted,'--line':settings.color_line,
    '--acid':settings.color_acid,'--cyan':settings.color_cyan,'--coral':settings.color_coral,'--violet':settings.color_violet
  };
  Object.entries(vars).forEach(([name,value])=>{if(/^#[0-9a-f]{6}$/i.test(String(value||'')))root.style.setProperty(name,value);});
  const cssId='avesso-admin-custom-css';
  let style=document.getElementById(cssId);
  if(!style){style=document.createElement('style');style.id=cssId;document.head.appendChild(style);}
  style.textContent=String(settings.custom_css||'').slice(0,20000);
  const siteName=String(settings.site_name||'AVESSO').trim()||'AVESSO';
  const tagline=String(settings.tagline||'menos palco, mais presença').trim();
  document.title=tagline?siteName+' — '+tagline:siteName;
  document.querySelectorAll('.brand > span:not(.brand-mark)').forEach(el=>{el.textContent=siteName;});
  let bar=document.getElementById('site-admin-announcement');
  if(!bar){bar=document.createElement('div');bar.id='site-admin-announcement';bar.className='site-admin-announcement hidden';document.body.appendChild(bar);}
  const announcement=String(settings.announcement||'').trim();
  bar.textContent=announcement;
  bar.classList.toggle('hidden',!announcement);
  document.documentElement.dataset.compactFeed=settings.layout_settings?.compact_feed?'1':'0';
}
async function loadSiteSettings(){
  const {data,error}=await supabase.from('site_settings').select('*').eq('id','global').maybeSingle();
  if(error||!data)return;
  state.siteSettings=data;
  applySiteSettings(data);
}
async function loadOwnModeration(){
  state.suspended=false;state.suspension=null;
  if(!state.profile?.id)return;
  const {data}=await supabase.from('user_moderation').select('suspended,reason,suspended_until,updated_at').eq('user_id',state.profile.id).maybeSingle();
  if(!data)return;
  const active=Boolean(data.suspended)&&(!data.suspended_until||new Date(data.suspended_until)>new Date());
  state.suspended=active;
  state.suspension=data;
  document.body.classList.toggle('account-suspended',active);
  if(active){
    const until=data.suspended_until?' até '+new Date(data.suspended_until).toLocaleString('pt-BR'):'';
    toast('Conta suspensa'+until+'. Você ainda pode consultar seu histórico, mas novas ações sociais estão bloqueadas.');
  }
}

function hydrateStories(rows=[]){
  const ids=[...new Set(rows.map(x=>x.author_id).filter(Boolean))];
  return (async()=>{
    let profiles={};
    if(ids.length){
      const {data}=await supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',ids);
      profiles=Object.fromEntries((data||[]).map(p=>[p.id,p]));
    }
    return Promise.all(rows.map(async row=>{
      let image_url='';
      if(row.image_path){
        const {data}=await supabase.storage.from('avesso-stories').createSignedUrl(row.image_path,300);
        image_url=data?.signedUrl||'';
      }
      return {...row,author:profiles[row.author_id]||{},image_url};
    }));
  })();
}

function storyTimeLeft(expiresAt){
  const ms=Math.max(0,new Date(expiresAt)-Date.now());
  const h=Math.floor(ms/3600000),m=Math.floor((ms%3600000)/60000);
  return h>0?`${h}h ${m}m`:`${Math.max(1,m)}min`;
}

function storyCardHtml(story,{compact=false}={}){
  const a=story.author||{};
  const isVideo=story.media_type==='video';
  const style=story.image_url&&!isVideo?'--story-thumb:url(\''+escapeAttr(story.image_url)+'\')':'';
  const viewed=story.viewed===true?'viewed ':story.viewed===false?'unseen ':'';
  return '<button class="story-card '+viewed+(compact?'compact ':'')+(isVideo?'has-video':'')+'" data-story-open="'+escapeAttr(story.id)+'" style="'+style+'">'+
    '<span class="story-ring"><i>'+avatarHtml(a.avatar_url,a.display_name||'?')+'</i></span>'+
    (isVideo?'<em class="story-card-media">▶ vídeo</em>':'')+
    '<span class="story-card-copy"><b>'+identityNameHtml(a.id,a.display_name||'humano')+'</b><small>'+(story.visibility==='amigos'?'amigos':'público')+' · '+storyTimeLeft(story.expires_at)+'</small></span>'+
  '</button>';
}

let storiesStripLastLoadAt=0,storiesStripQueued=false;
async function loadStoriesStrip(){
  const sinceStories=Date.now()-storiesStripLastLoadAt;
  if(sinceStories<6000){
    if(!storiesStripQueued){storiesStripQueued=true;setTimeout(()=>{storiesStripQueued=false;loadStoriesStrip();},6000-sinceStories);}
    return;
  }
  storiesStripLastLoadAt=Date.now();
  const host=$('#stories-zone');
  if(!host||!state.profile||state.tab!=='feed'||state.siteSettings?.story_settings?.enabled===false){host?.classList.add('hidden');return;}
  host.classList.remove('hidden');
  const {data,error}=await supabase.from('stories').select('id,author_id,body,image_path,media_type,visibility,created_at,expires_at').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(60);
  if(error){host.innerHTML='<div class="stories-error">stories deram tela azul.</div>';return;}
  const stories=await hydrateStories((data||[]).filter(s=>!isPeerBlocked(s.author_id)));
  const storyIds=stories.map(row=>row.id).filter(Boolean);
  let viewedIds=new Set();
  if(storyIds.length){
    const {data:viewedRows}=await supabase.from('story_views').select('story_id').eq('user_id',state.profile.id).in('story_id',storyIds);
    viewedIds=new Set((viewedRows||[]).map(row=>row.story_id));
  }
  stories.forEach(row=>{row.viewed=row.author_id===state.profile.id||viewedIds.has(row.id);});
  const latestByAuthor=[],seen=new Set();
  for(const row of stories){if(!seen.has(row.author_id)){seen.add(row.author_id);latestByAuthor.push(row);}}
  host.innerHTML=`<div class="stories-head"><div><span class="section-code">STORIES // 24H</span><b>temporário, como toda boa decisão na internet</b></div><button id="story-create-feed">＋ postar story</button></div><div class="stories-strip"><button class="story-new-card" id="story-create-feed-card"><span class="story-ring self"><i>${avatarHtml(state.profile.avatar_url,state.profile.display_name)}</i><em>＋</em></span><b>seu story</b><small>24h e acabou</small></button>${latestByAuthor.map(row=>storyCardHtml(row,{compact:true})).join('')}</div>`;
  $('#story-create-feed')?.addEventListener('click',openStoryCreate);
  $('#story-create-feed-card')?.addEventListener('click',openStoryCreate);
  const storySequence=latestByAuthor.map(row=>row.id);
  host.querySelectorAll('[data-story-open]').forEach(button=>button.onclick=()=>openStory(button.dataset.storyOpen,{sequence:storySequence}));
  const strip=host.querySelector('.stories-strip');
  if(strip&&!strip.dataset.desktopWheelBound){
    strip.dataset.desktopWheelBound='1';
    strip.addEventListener('wheel',event=>{
      if(!window.matchMedia('(min-width: 821px)').matches)return;
      if(strip.scrollWidth<=strip.clientWidth+2)return;
      if(Math.abs(event.deltaY)<=Math.abs(event.deltaX))return;
      event.preventDefault();
      strip.scrollLeft+=event.deltaY;
    },{passive:false});
  }
}

function clearStoryPreview(){
  if(state.storyPreviewUrl){try{URL.revokeObjectURL(state.storyPreviewUrl);}catch{}}
  state.storyPreviewUrl='';
  const box=$('#story-image-preview');
  if(box){box.classList.add('hidden');box.innerHTML='';}
}
function stopStoryCamera(){
  clearTimeout(state.storyRecordStopTimer);state.storyRecordStopTimer=null;
  if(state.storyCameraRecorder&&state.storyCameraRecorder.state!=='inactive'){
    try{state.storyCameraRecorder.stop();}catch{}
  }
  state.storyCameraRecorder=null;
  state.storyCameraRecording=false;
  state.storyCameraChunks=[];
  if(state.storyCameraStream)state.storyCameraStream.getTracks().forEach(track=>track.stop());
  state.storyCameraStream=null;
  const video=$('#story-camera-preview');if(video)video.srcObject=null;
  $('#story-camera-panel')?.classList.add('hidden');
  const record=$('#story-camera-record');
  if(record){record.classList.remove('recording');record.textContent='● gravar vídeo';}
}
function storySelectedFile(){
  return state.storyCapturedFile||$('#story-image')?.files?.[0]||null;
}
function renderStoryMediaPreview(file){
  clearStoryPreview();
  if(!file)return;
  const box=$('#story-image-preview');if(!box)return;
  const url=URL.createObjectURL(file);state.storyPreviewUrl=url;
  const isVideo=file.type.startsWith('video/');
  if(isVideo){
    box.innerHTML='<video src="'+escapeAttr(url)+'" controls playsinline preload="metadata"></video><small>'+escapeHtml(file.name)+' · vídeo</small>';
  }else{
    box.innerHTML='<img src="'+escapeAttr(url)+'" alt="prévia do story"><small>'+escapeHtml(file.name)+' · imagem</small>';
  }
  box.classList.remove('hidden');
}
async function openStoryCamera(){
  if(state.siteSettings?.story_settings?.camera_enabled===false)return toast('A câmera dos Stories está desativada nas configurações globais.');
  if(!navigator.mediaDevices?.getUserMedia)return toast('Este navegador não liberou câmera para o AVESSO.');
  stopStoryCamera();
  const constraints={
    video:{facingMode:{ideal:state.storyCameraFacing},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}},
    audio:true
  };
  let stream;
  try{stream=await navigator.mediaDevices.getUserMedia(constraints);}
  catch{
    try{stream=await navigator.mediaDevices.getUserMedia({video:constraints.video,audio:false});}
    catch{return toast('A câmera não abriu. Confira a permissão do navegador e se outro aplicativo não sequestrou a lente.');}
  }
  state.storyCameraStream=stream;
  const video=$('#story-camera-preview');
  if(video){video.srcObject=stream;video.play().catch(()=>{});}
  $('#story-camera-panel')?.classList.remove('hidden');
  const status=$('#story-camera-status');
  if(status)status.textContent='CAMERA.SYS // '+(state.storyCameraFacing==='user'?'frontal':'traseira');
}
async function switchStoryCamera(){
  state.storyCameraFacing=state.storyCameraFacing==='user'?'environment':'user';
  await openStoryCamera();
}
function takeStoryPhoto(){
  const video=$('#story-camera-preview');
  if(!video||!state.storyCameraStream||!video.videoWidth)return toast('A câmera ainda está acordando.');
  const canvas=document.createElement('canvas');
  const max=1600,scale=Math.min(1,max/video.videoWidth);
  canvas.width=Math.max(1,Math.round(video.videoWidth*scale));
  canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
  const ctx=canvas.getContext('2d');
  if(state.storyCameraFacing==='user'){ctx.translate(canvas.width,0);ctx.scale(-1,1);}
  ctx.drawImage(video,0,0,canvas.width,canvas.height);
  canvas.toBlob(blob=>{
    if(!blob)return toast('A foto virou metafísica antes de virar arquivo.');
    state.storyCapturedFile=new File([blob],'avesso-story-'+Date.now()+'.jpg',{type:'image/jpeg'});
    const input=$('#story-image');if(input)input.value='';
    renderStoryMediaPreview(state.storyCapturedFile);
    stopStoryCamera();
  },'image/jpeg',.9);
}
function preferredStoryVideoMime(){
  const candidates=['video/webm;codecs=vp8,opus','video/webm','video/mp4'];
  return candidates.find(type=>window.MediaRecorder?.isTypeSupported?.(type))||'';
}
function toggleStoryRecording(){
  if(!state.storyCameraStream){openStoryCamera();return;}
  if(!window.MediaRecorder)return toast('Este navegador vê vídeo, mas decidiu não saber gravá-lo. Modernidade seletiva.');
  if(state.storyCameraRecorder?.state==='recording'){
    clearTimeout(state.storyRecordStopTimer);state.storyRecordStopTimer=null;
    state.storyCameraRecorder.stop();
    return;
  }
  const mime=preferredStoryVideoMime();
  let recorder;
  try{recorder=new MediaRecorder(state.storyCameraStream,mime?{mimeType:mime}:undefined);}
  catch{return toast('O gravador não conseguiu negociar um formato com este navegador.');}
  state.storyCameraRecorder=recorder;
  state.storyCameraChunks=[];
  recorder.ondataavailable=e=>{if(e.data?.size)state.storyCameraChunks.push(e.data);};
  recorder.onstop=()=>{
    clearTimeout(state.storyRecordStopTimer);state.storyRecordStopTimer=null;
    const type=recorder.mimeType||mime||'video/webm';
    const blob=new Blob(state.storyCameraChunks,{type});
    if(blob.size){
      const ext=type.includes('mp4')?'mp4':'webm';
      state.storyCapturedFile=new File([blob],'avesso-story-'+Date.now()+'.'+ext,{type});
      const input=$('#story-image');if(input)input.value='';
      renderStoryMediaPreview(state.storyCapturedFile);
    }
    state.storyCameraRecording=false;
    const button=$('#story-camera-record');
    if(button){button.classList.remove('recording');button.textContent='● gravar vídeo';}
    state.storyCameraRecorder=null;
    if(state.storyCameraStream)state.storyCameraStream.getTracks().forEach(track=>track.stop());
    state.storyCameraStream=null;
    const live=$('#story-camera-preview');if(live)live.srcObject=null;
    $('#story-camera-panel')?.classList.add('hidden');
  };
  recorder.start(250);
  state.storyCameraRecording=true;
  const button=$('#story-camera-record');
  if(button){button.classList.add('recording');button.textContent='■ parar gravação';}
  const status=$('#story-camera-status');if(status)status.textContent='REC // máximo 15 segundos';
  state.storyRecordStopTimer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop();},15000);
}
function openStoryCreate(){
  const dialog=$('#story-create-dialog');if(!dialog)return;
  stopStoryCamera();
  state.storyCapturedFile=null;
  clearStoryPreview();
  $('#story-create-message').textContent='';
  $('#story-body').value='';
  $('#story-image').value='';
  $('#story-visibility').value='publico';
  if(!dialog.open)openCompatDialog(dialog);
  setTimeout(()=>$('#story-body')?.focus(),40);
}

async function publishStory(){
  if(state.storyBusy)return;
  const body=String($('#story-body')?.value||'').trim().slice(0,420);
  let file=storySelectedFile();
  if(file&&/^image\/(jpeg|png|webp)$/i.test(file.type||''))file=await compressImageFile(file,{maxEdge:1600,quality:.82});
  const visibility=$('#story-visibility')?.value==='amigos'?'amigos':'publico';
  const mediaType=file?(file.type.startsWith('video/')?'video':'image'):null;
  if(!body&&!file)return toast('Story vazio dura zero horas. Eficiência admirável, utilidade discutível.');
  if(file&&mediaType==='image'&&file.size>8*1024*1024)return toast('Imagem de story: até 8 MB. Pixels também pagam aluguel.');
  if(file&&mediaType==='video'&&file.size>30*1024*1024)return toast('Vídeo de story: até 30 MB. Não vamos recriar um streaming dentro do feed.');
  if(file&&mediaType==='image'&&!/^image\/(jpeg|png|webp|gif)$/i.test(file.type))return toast('Imagem de story aceita JPG, PNG, WEBP ou GIF.');
  if(file&&mediaType==='video'&&!/^video\/(webm|mp4|quicktime)$/i.test(file.type))return toast('Vídeo de story aceita WEBM, MP4 ou MOV.');
  state.storyBusy=true;
  const btn=$('#story-publish');if(btn){btn.disabled=true;btn.textContent='subindo para a internet...';}
  let created=null,mediaPath=null;
  try{
    const ins=await supabase.from('stories').insert({author_id:state.profile.id,body,visibility,media_type:mediaType}).select().single();
    if(ins.error)throw ins.error;
    created=ins.data;
    if(file){
      mediaPath=state.profile.id+'/'+created.id+'/'+crypto.randomUUID()+'-'+safeFileName(file.name);
      const up=await supabase.storage.from('avesso-stories').upload(mediaPath,file,{cacheControl:'86400',upsert:false,contentType:file.type});
      if(up.error)throw up.error;
      const upd=await supabase.from('stories').update({image_path:mediaPath,media_type:mediaType}).eq('id',created.id);
      if(upd.error)throw upd.error;
    }
    stopStoryCamera();
    clearStoryPreview();
    state.storyCapturedFile=null;
    closeCompatDialog($('#story-create-dialog'));
    toast(mediaType==='video'?'Vídeo no story. Ele tem 24 horas antes do esquecimento institucional.':'Story publicado. O relógio de 24h já está julgando.');
    trackAction('story_posted','stories',{visibility,media_type:mediaType||'text'});
    await loadStoriesStrip();
    if(state.tab==='profile')loadProfileStories(state.profile.id,'#profile-story-list');
  }catch(err){
    if(mediaPath)await supabase.storage.from('avesso-stories').remove([mediaPath]);
    if(created?.id)await supabase.from('stories').delete().eq('id',created.id);
    console.error('story publish',err);
    toast(err?.code==='P0001'?'Stories demais em pouco tempo. Dê alguns minutos ao servidor.':'O story caiu antes de completar 24 horas.');
  }finally{
    state.storyBusy=false;
    if(btn){btn.disabled=false;btn.textContent='publicar por 24h';}
  }
}

async function loadProfileStories(userId,selector){
  const host=$(selector);if(!host||!userId)return;
  const {data,error}=await supabase.from('stories').select('id,author_id,body,image_path,media_type,visibility,created_at,expires_at').eq('author_id',userId).gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false});
  if(error){host.innerHTML='<p class="story-empty">Os stories se perderam no cache.</p>';return;}
  const stories=await hydrateStories(data||[]);
  host.innerHTML=stories.map(s=>storyCardHtml(s)).join('')||'<p class="story-empty">Nenhum story ativo. A internet sobreviveu.</p>';
  const storySequence=stories.map(s=>s.id);
  host.querySelectorAll('[data-story-open]').forEach(b=>b.onclick=()=>openStory(b.dataset.storyOpen,{sequence:storySequence}));
}


const STORY_VIEW_MS=10000;
const storyPreloadCache=new Map();
function storyDesktopEnabled(){return window.matchMedia('(min-width: 821px)').matches;}
async function preloadStoryOffset(delta=1){
  const seq=state.storySequence||[];
  const index=seq.indexOf(state.storyCurrentId);
  const id=index>=0?seq[index+delta]:null;
  if(!id||storyPreloadCache.has(id))return;
  storyPreloadCache.set(id,{loading:true,at:Date.now()});
  try{
    const {data:row,error}=await supabase.from('stories').select('id,image_path,media_type,expires_at').eq('id',id).gt('expires_at',new Date().toISOString()).maybeSingle();
    if(error||!row?.image_path){storyPreloadCache.set(id,{url:'',media_type:row?.media_type||null,at:Date.now()});return;}
    const signed=await supabase.storage.from('avesso-stories').createSignedUrl(row.image_path,300);
    const url=signed.data?.signedUrl||'';
    storyPreloadCache.set(id,{url,media_type:row.media_type||null,at:Date.now()});
    if(!url)return;
    if(row.media_type==='video'){
      const video=document.createElement('video');
      video.preload='metadata';video.muted=true;video.src=url;video.load();
    }else{
      const image=new Image();image.decoding='async';image.src=url;
    }
  }catch{storyPreloadCache.delete(id);}
}
function ensureStoryDesktopKeyboard(){
  if(document.documentElement.dataset.storyDesktopKeysBound)return;
  document.documentElement.dataset.storyDesktopKeysBound='1';
  document.addEventListener('keydown',event=>{
    const dialog=$('#story-view-dialog');
    if(!dialog?.open||!storyDesktopEnabled())return;
    const active=document.activeElement;
    const typing=active?.matches?.('input,textarea,select,[contenteditable="true"]');
    if(event.key==='Escape'){
      event.preventDefault();closeStoryViewer();return;
    }
    if(typing)return;
    if(event.key==='ArrowLeft'){
      event.preventDefault();openStoryOffset(-1);return;
    }
    if(event.key==='ArrowRight'){
      event.preventDefault();openStoryOffset(1);return;
    }
    if(event.code==='Space'){
      const video=dialog.querySelector('.story-video');
      if(!video)return;
      event.preventDefault();
      if(video.paused)video.play().catch(()=>{});
      else video.pause();
    }
  });
}
function clearStoryTimer(){
  if(state.storyTimer){clearTimeout(state.storyTimer);state.storyTimer=null;}
}
function closeStoryViewer(){
  clearStoryTimer();
  state.storyCurrentId=null;
  const dialog=$('#story-view-dialog');
  if(dialog?.open)closeCompatDialog(dialog);
}
function scheduleStoryAdvance(){
  clearStoryTimer();
  const dialog=$('#story-view-dialog');
  if(!dialog?.open||!state.storyCurrentId)return;
  state.storyTimer=setTimeout(()=>{
    const currentIndex=state.storySequence.indexOf(state.storyCurrentId);
    const nextId=currentIndex>=0?state.storySequence[currentIndex+1]:null;
    if(nextId)openStory(nextId,{sequence:state.storySequence,auto:true});
    else closeStoryViewer();
  },STORY_VIEW_MS);
}
function pauseStoryTimer(){clearStoryTimer();}
function resumeStoryTimer(){if($('#story-view-dialog')?.open)scheduleStoryAdvance();}

function storyProgressHtml(storyId){
  const seq=state.storySequence||[];
  if(!seq.length)return'';
  const current=Math.max(0,seq.indexOf(storyId));
  return `<div class="story-progress" aria-hidden="true">${seq.map((id,index)=>`<i class="${index<current?'done':index===current?'active':''}"></i>`).join('')}</div>`;
}
function openStoryOffset(delta){
  const seq=state.storySequence||[];
  const index=seq.indexOf(state.storyCurrentId);
  if(index<0)return;
  const next=seq[index+delta];
  if(next)openStory(next,{sequence:seq});
  else if(delta>0)closeStoryViewer();
}
function bindStoryStageGestures(stage){
  if(!stage||stage.dataset.gesturesBound)return;
  stage.dataset.gesturesBound='1';
  let start=null,holdTimer=null;
  const clear=()=>{clearTimeout(holdTimer);holdTimer=null;};
  stage.addEventListener('pointerdown',e=>{
    if(e.target.closest('video,button,a,input,textarea'))return;
    start={x:e.clientX,y:e.clientY,t:Date.now()};
    holdTimer=setTimeout(()=>pauseStoryTimer(),260);
  });
  stage.addEventListener('pointerup',e=>{
    if(!start)return;
    const s=start;start=null;clear();
    const dx=e.clientX-s.x,dy=e.clientY-s.y,elapsed=Date.now()-s.t;
    if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.3){
      dx<0?openStoryOffset(1):openStoryOffset(-1);
      return;
    }
    if(Math.abs(dy)>90&&Math.abs(dy)>Math.abs(dx)*1.2){
      closeStoryViewer();return;
    }
    if(elapsed<260&&Math.abs(dx)<16&&Math.abs(dy)<16){
      const rect=stage.getBoundingClientRect();
      const local=e.clientX-rect.left;
      if(local<rect.width*.34)openStoryOffset(-1);
      else if(local>rect.width*.66)openStoryOffset(1);
    }else resumeStoryTimer();
  });
  stage.addEventListener('pointercancel',()=>{start=null;clear();resumeStoryTimer();});
}
async function openStory(storyId,options={}){
  const {data:story,error}=await supabase.from('stories').select('id,author_id,body,image_path,media_type,visibility,created_at,expires_at').eq('id',storyId).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(error||!story){if(options.auto)closeStoryViewer();return toast('Este story expirou ou você não pode vê-lo. O tempo venceu outra vez.');}
  if(isPeerBlocked(story.author_id))return toast('Este usuário está bloqueado. O story ficou do outro lado da porta.');
  const suppliedSequence=Array.isArray(options.sequence)?options.sequence.filter(Boolean):[];
  if(suppliedSequence.length)state.storySequence=[...new Set(suppliedSequence)];
  else if(!state.storySequence.includes(storyId))state.storySequence=[storyId];
  state.storyCurrentId=storyId;
  clearStoryTimer();
  if(story.author_id!==state.profile.id){
    supabase.from('story_views').upsert({story_id:story.id,user_id:state.profile.id,viewed_at:new Date().toISOString()},{onConflict:'story_id,user_id'}).then(()=>{});
  }
  const [authorRes,reactionsRes,commentsRes]=await Promise.all([
    supabase.from('profiles').select('id,display_name,handle,avatar_url').eq('id',story.author_id).maybeSingle(),
    supabase.from('story_reactions').select('story_id,user_id,reaction,created_at').eq('story_id',story.id),
    supabase.from('story_comments').select('id,story_id,user_id,body,created_at').eq('story_id',story.id).order('created_at',{ascending:true}).limit(120)
  ]);
  let image_url='';
  if(story.image_path){
    const cached=storyPreloadCache.get(story.id);
    const cacheFresh=cached?.url&&(Date.now()-Number(cached.at||0)<240000);
    if(cacheFresh)image_url=cached.url;
    else{
      const signed=await supabase.storage.from('avesso-stories').createSignedUrl(story.image_path,300);
      image_url=signed.data?.signedUrl||'';
      if(image_url)storyPreloadCache.set(story.id,{url:image_url,media_type:story.media_type||null,at:Date.now()});
    }
  }
  const storyIsVideo=story.media_type==='video';
  const comments=commentsRes.data||[],commentIds=[...new Set(comments.map(x=>x.user_id))];
  let commentProfiles={};
  if(commentIds.length){
    const {data}=await supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',commentIds);
    commentProfiles=Object.fromEntries((data||[]).map(p=>[p.id,p]));
  }
  const reactions=reactionsRes.data||[];
  const reactionHtml=STORY_REACTIONS.map(([id,icon,label])=>{
    const rows=reactions.filter(x=>x.reaction===id),active=rows.some(x=>x.user_id===state.profile.id);
    return `<button class="story-reaction ${active?'active':''}" data-story-react="${id}"><span>${icon}</span>${label}${rows.length?` <b>${rows.length}</b>`:''}</button>`;
  }).join('');
  const a=authorRes.data||{},canDelete=story.author_id===state.profile.id;
  const commentsHtml=comments.map(row=>{const p=commentProfiles[row.user_id]||{};return `<article class="story-comment"><span class="mini-avatar">${avatarHtml(p.avatar_url,p.display_name||'?')}</span><div><b>${identityNameHtml(row.user_id,p.display_name||'alguém')}</b><small>@${escapeHtml(p.handle||'...')} · ${ago(row.created_at)}</small><p>${escapeHtml(row.body)}</p></div></article>`;}).join('')||'<p class="story-empty">Sem comentários. O silêncio também expira.</p>';
  let viewsHtml='';
  if(canDelete){
    const {data:viewRows}=await supabase.from('story_views').select('user_id,viewed_at').eq('story_id',story.id).order('viewed_at',{ascending:false}).limit(120);
    const viewerIds=[...new Set((viewRows||[]).map(x=>x.user_id))];
    let viewerProfiles={};
    if(viewerIds.length){
      const {data:viewerData}=await supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',viewerIds);
      viewerProfiles=Object.fromEntries((viewerData||[]).map(p=>[p.id,p]));
    }
    viewsHtml=`<details class="story-views"><summary>visto por <b>${viewRows?.length||0}</b></summary><div>${(viewRows||[]).map(row=>{const p=viewerProfiles[row.user_id]||{};return `<button type="button" data-profile-id="${row.user_id}"><span class="mini-avatar">${avatarHtml(p.avatar_url,p.display_name||'?')}</span><span><b>${escapeHtml(p.display_name||'alguém')}</b><small>@${escapeHtml(p.handle||'...')} · ${ago(row.viewed_at)}</small></span></button>`}).join('')||'<p>ninguém ainda.</p>'}</div></details>`;
  }
  const host=$('#story-view-content');
  host.innerHTML=`<article class="story-view-card">
    ${storyProgressHtml(story.id)}
    <header><span class="story-ring"><i>${avatarHtml(a.avatar_url,a.display_name||'?')}</i></span><div><b>${identityNameHtml(story.author_id,a.display_name||'humano')}</b><small>@${escapeHtml(a.handle||'...')} · ${story.visibility==='amigos'?'só amigos':'público'} · expira em ${storyTimeLeft(story.expires_at)}</small></div><span class="story-desktop-shortcuts">← → navegar · espaço vídeo · ESC fechar</span>${canDelete?'<button id="story-delete" class="story-delete">apagar</button>':''}</header>
    <div class="story-stage ${image_url?'has-image':''} ${storyIsVideo?'has-video':''}" style="${image_url&&!storyIsVideo?`--story-image:url('${escapeAttr(image_url)}')`:''}">${image_url?(storyIsVideo?`<video class="story-video" src="${escapeAttr(image_url)}" controls playsinline preload="metadata"></video>`:`<img src="${escapeAttr(image_url)}" alt="Story de ${escapeAttr(a.display_name||'usuário')}" decoding="async" fetchpriority="high">`):''}${story.body?`<p>${escapeHtml(story.body)}</p>`:''}<button type="button" class="story-nav story-nav-prev" aria-label="Story anterior">‹</button><button type="button" class="story-nav story-nav-next" aria-label="Próximo story">›</button></div>
    ${viewsHtml}
    <div class="story-reactions">${reactionHtml}</div>
    <section class="story-comments"><h3>respostas // sem plateia</h3><div class="story-comment-list">${commentsHtml}</div><div class="story-comment-compose"><textarea id="story-comment-body" maxlength="420" placeholder="responda antes que isso desapareça..."></textarea><div><button id="story-comment-emoticons" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="story-comment-palette">☻ avessícones</button><button id="story-comment-send" type="button">responder</button></div><div id="story-comment-palette" class="feed-emoticon-palette hidden"></div></div></section>
  </article>`;
  const dialog=$('#story-view-dialog');if(!dialog.open)openCompatDialog(dialog);
  ensureStoryDesktopKeyboard();
  if(storyDesktopEnabled()&&canDelete)host.querySelector('.story-views')?.setAttribute('open','');
  host.querySelector('.story-nav-prev')?.addEventListener('click',()=>openStoryOffset(-1));
  host.querySelector('.story-nav-next')?.addEventListener('click',()=>openStoryOffset(1));
  bindStoryStageGestures(host.querySelector('.story-stage'));
  host.querySelectorAll('[data-profile-id]').forEach(b=>b.onclick=()=>openPublicProfile(b.dataset.profileId));
  host.querySelectorAll('[data-story-react]').forEach(b=>b.onclick=()=>toggleStoryReaction(story.id,b.dataset.storyReact));
  $('#story-comment-send').onclick=()=>sendStoryComment(story.id);
  // Avessícones do story: delegação única em setupFeedEmoticons.
  const storyVideo=host.querySelector('.story-video');
  storyVideo?.addEventListener('play',pauseStoryTimer);
  storyVideo?.addEventListener('pause',resumeStoryTimer);
  storyVideo?.addEventListener('ended',resumeStoryTimer);
  const commentInput=$('#story-comment-body');
  commentInput?.addEventListener('focus',pauseStoryTimer);
  commentInput?.addEventListener('blur',resumeStoryTimer);
  if(canDelete)$('#story-delete').onclick=()=>deleteStory(story);
  scheduleStoryAdvance();
  preloadStoryOffset(1);
  preloadStoryOffset(-1);
}

async function toggleStoryReaction(storyId,reaction){
  if(!STORY_REACTIONS.some(x=>x[0]===reaction))return;
  const {data:existing}=await supabase.from('story_reactions').select('reaction').eq('story_id',storyId).eq('user_id',state.profile.id).maybeSingle();
  const result=existing?.reaction===reaction
    ?await supabase.from('story_reactions').delete().eq('story_id',storyId).eq('user_id',state.profile.id)
    :await supabase.from('story_reactions').upsert({story_id:storyId,user_id:state.profile.id,reaction},{onConflict:'story_id,user_id'});
  if(result.error)return rateLimitToast(result.error,'A reação ao story teve uma reação adversa.');
  if(existing?.reaction!==reaction)dispatchPush('story_reaction',storyId);
  trackAction('story_reaction','stories',{story_id:storyId,reaction});
  openStory(storyId,{sequence:state.storySequence});
}

async function sendStoryComment(storyId){
  const input=$('#story-comment-body'),body=String(input?.value||'').trim().slice(0,420);
  if(!body)return toast('Resposta vazia é só telepatia com interface.');
  const {data:commentRow,error}=await supabase.from('story_comments').insert({story_id:storyId,user_id:state.profile.id,body}).select('id').single();
  if(error)return rateLimitToast(error,'A resposta não chegou ao story.');
  dispatchPush('story_comment',commentRow?.id);
  input.value='';trackAction('story_reply','stories',{story_id:storyId});openStory(storyId,{sequence:state.storySequence});
}

async function deleteStory(story){
  if(!confirm('Apagar este story agora? Ele já estava com os dias contados.'))return;
  if(story.image_path)await supabase.storage.from('avesso-stories').remove([story.image_path]);
  const {error}=await supabase.from('stories').delete().eq('id',story.id).eq('author_id',state.profile.id);
  if(error)return toast('O story se recusou a morrer antes do prazo.');
  closeStoryViewer();toast('Story apagado.');
  loadStoriesStrip();
  if(state.tab==='profile')loadProfileStories(state.profile.id,'#profile-story-list');
}

async function notifyStoryEvent(row){
  if(!row||row.recipient_id!==state.profile?.id)return;
  const actor=await profileById(row.actor_id);
  const label=row.kind==='comment'?'respondeu ao seu story':`reagiu ao seu story: ${STORY_REACTIONS.find(x=>x[0]===row.reaction)?.[2]||'reação'}`;
  socialNotify({title:'STORY.EXE',body:`${actor?.display_name||'Alguém'} ${label}.`,avatar:actor?.avatar_url||'',kind:'story',target:{type:'story',id:row.story_id},action:()=>openStory(row.story_id)});
  await supabase.from('story_notifications').update({read_at:new Date().toISOString()}).eq('id',row.id).eq('recipient_id',state.profile.id);
}

async function loadStoryNotifications(){
  if(!state.profile?.id)return;
  const {data}=await supabase.from('story_notifications').select('*').eq('recipient_id',state.profile.id).is('read_at',null).order('created_at',{ascending:false}).limit(5);
  for(const row of [...(data||[])].reverse())await notifyStoryEvent(row);
}

function startStoryRealtime(){
  if(state.storyChannel||!state.profile?.id)return;
  state.storyChannel=supabase.channel(`avesso-stories-${state.profile.id}-${Date.now()}`)
    .on('postgres_changes',{event:'*',schema:'public',table:'stories'},()=>{if(isFeedTab())loadStoriesStrip();if(state.tab==='profile')loadProfileStories(state.profile.id,'#profile-story-list');})
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'story_notifications',filter:`recipient_id=eq.${state.profile.id}`},payload=>notifyStoryEvent(payload.new))
    .subscribe();
}

function stopStoryRealtime(){
  if(state.storyChannel)supabase.removeChannel(state.storyChannel);
  state.storyChannel=null;
}
function audioContext(){
  try{
    if(!state.audioCtx)state.audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    if(state.audioCtx.state==='suspended')state.audioCtx.resume().catch(()=>{});
    return state.audioCtx;
  }catch{return null;}
}
function playUiSound(kind='message'){
  const ctx=audioContext();if(!ctx)return;
  const now=ctx.currentTime;
  const tones=kind==='attention'?[660,880,660,1040,880,1170]:kind==='friend'?[520,660]:kind==='online'?[523,659,784]:kind==='guestbook'?[494,659,740]:[740,880];
  tones.forEach((freq,i)=>{
    const o=ctx.createOscillator(),g=ctx.createGain();
    o.type=kind==='attention'?'square':'sine';o.frequency.value=freq;
    g.gain.setValueAtTime(0.0001,now+i*.11);
    g.gain.exponentialRampToValueAtTime(kind==='attention'?.08:.045,now+i*.11+.015);
    g.gain.exponentialRampToValueAtTime(0.0001,now+i*.11+.09);
    o.connect(g);g.connect(ctx.destination);o.start(now+i*.11);o.stop(now+i*.11+.1);
  });
}
document.addEventListener('pointerdown',()=>audioContext(),{once:true});
function ensureSocialNotifyHost(){
  let host=$('#social-notifications');
  if(!host){host=document.createElement('div');host.id='social-notifications';host.className='social-notifications';document.body.appendChild(host);}
  return host;
}
function notificationPermissionLabel(){
  if(!('Notification' in window))return'notificações indisponíveis';
  if(Notification.permission==='granted')return'notificações ativas';
  if(Notification.permission==='denied')return'notificações bloqueadas';
  return'ativar notificações';
}
async function requestBrowserNotifications({quiet=false}={}){
  if(!('Notification' in window)){if(!quiet)toast('Este navegador não oferece notificações do sistema.');return false;}
  if(Notification.permission==='granted'){ensureWebPushSubscription();return true;}
  if(Notification.permission==='denied'){if(!quiet)toast('As notificações foram bloqueadas no navegador. Libere a permissão do site para voltar a 2006 com dignidade.');return false;}
  try{
    const result=await Notification.requestPermission();
    if(result==='granted')await ensureWebPushSubscription();
    if(!quiet)toast(result==='granted'?'Notificações ativadas no celular. O AVESSO agora consegue bater na porta mesmo fechado.':'Sem permissão, o AVESSO só consegue avisar dentro da própria aba.');
    return result==='granted';
  }catch{return false;}
}
window.addEventListener('avesso:request-notifications',async()=>{
  const granted=await requestBrowserNotifications();
  window.dispatchEvent(new CustomEvent('avesso:notification-permission',{detail:{
    permission:('Notification' in window)?Notification.permission:'unsupported',
    granted
  }}));
});

function armBrowserNotifications(){
  if(state.notificationPermissionArmed||!('Notification' in window)||Notification.permission!=='default')return;
  state.notificationPermissionArmed=true;
  const ask=()=>{state.notificationPermissionArmed=false;requestBrowserNotifications({quiet:true});};
  document.addEventListener('pointerdown',ask,{once:true,capture:true});
}
async function registerNotificationWorker(){
  if(state.notificationRegistration||!('serviceWorker' in navigator))return state.notificationRegistration;
  try{
    state.notificationRegistration=await navigator.serviceWorker.register(new URL('sw.js',SITE_URL).href,{scope:new URL('./',SITE_URL).pathname,updateViaCache:'none'});
    const registration=state.notificationRegistration;
    let controllerSeen=Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      if(controllerSeen)window.dispatchEvent(new CustomEvent('avesso:update-ready'));
      controllerSeen=true;
    });
    const watchInstalling=worker=>{
      if(!worker)return;
      worker.addEventListener('statechange',()=>{
        if(['installed','activated'].includes(worker.state)&&navigator.serviceWorker.controller){
          window.dispatchEvent(new CustomEvent('avesso:update-ready'));
        }
      });
    };
    registration.addEventListener('updatefound',()=>watchInstalling(registration.installing));
    if(registration.waiting&&navigator.serviceWorker.controller)window.dispatchEvent(new CustomEvent('avesso:update-ready'));
    registration.update().catch(()=>{});
    return registration;
  }catch{return null;}
}
function pushKeyBytes(value=''){
  const padding='='.repeat((4-value.length%4)%4);
  const base64=(value+padding).replace(/-/g,'+').replace(/_/g,'/');
  const raw=atob(base64);
  return Uint8Array.from([...raw].map(char=>char.charCodeAt(0)));
}
async function ensureWebPushSubscription(){
  if(!state.profile?.id||!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)||Notification.permission!=='granted')return false;
  try{
    const registration=await registerNotificationWorker();
    if(!registration)return false;
    const {data:keyData,error:keyError}=await supabase.functions.invoke('send-push',{body:{action:'public-key'}});
    if(keyError||!keyData?.publicKey)return false;
    let subscription=await registration.pushManager.getSubscription();
    if(!subscription){
      subscription=await registration.pushManager.subscribe({
        userVisibleOnly:true,
        applicationServerKey:pushKeyBytes(keyData.publicKey)
      });
    }
    const serialized=subscription.toJSON();
    const keys=serialized.keys||{};
    if(!serialized.endpoint||!keys.p256dh||!keys.auth)return false;
    const {error}=await supabase.from('push_subscriptions').upsert({
      user_id:state.profile.id,
      endpoint:serialized.endpoint,
      p256dh:keys.p256dh,
      auth:keys.auth,
      user_agent:String(navigator.userAgent||'').slice(0,500),
      updated_at:new Date().toISOString()
    },{onConflict:'endpoint'});
    return !error;
  }catch{return false;}
}
function dispatchPush(event_type,entity_id){
  if(!state.session?.user?.id||!event_type||!entity_id)return;
  supabase.functions.invoke('send-push',{body:{action:'send',event_type,entity_id:String(entity_id)}}).catch(()=>{});
}
async function browserNotify({title='AVESSO',body='',avatar='',kind='message',action=null,target=null,dedupeKey=''}={}){
  if((!document.hidden&&document.hasFocus())||!('Notification' in window)||Notification.permission!=='granted')return;
  const icon=avatar?new URL(avatar,SITE_URL).href:new URL('assets/avatars/robo-01.svg',SITE_URL).href;
  const options={
    body,
    icon,
    badge:new URL('assets/avatars/robo-01.svg',SITE_URL).href,
    tag:(dedupeKey?`avesso-${dedupeKey}`:`avesso-${kind}-${title}`).slice(0,180),
    renotify:true,
    silent:false,
    vibrate:[90,45,90],
    timestamp:Date.now(),
    data:{url:target?.type&&target?.id?avessoShareUrl(target.type,target.id):SITE_URL,kind,target}
  };
  try{
    const registration=await registerNotificationWorker();
    const pushSubscription=registration?.pushManager?await registration.pushManager.getSubscription().catch(()=>null):null;
    if(pushSubscription)return;
    if(registration?.showNotification){await registration.showNotification(title,options);return;}
    const n=new Notification(title,options);
    n.onclick=()=>{window.focus();n.close();if(typeof action==='function')action();};
    setTimeout(()=>n.close(),9000);
  }catch{}
}
const recentSocialNotifications=new Map();
function socialNotificationDedupeKey({kind='message',title='',body='',target=null}={}){
  const targetKey=target?.type&&target?.id?`${target.type}:${target.id}`:'';
  return [kind,targetKey,title,body].join('|').toLowerCase();
}
function socialNotify({title='AVESSO',body='',avatar='',kind='message',action=null,sound=true,target=null}={}){
  const dedupeKey=socialNotificationDedupeKey({kind,title,body,target});
  const now=Date.now();
  const seenAt=recentSocialNotifications.get(dedupeKey)||0;
  if(now-seenAt<3500)return;
  recentSocialNotifications.set(dedupeKey,now);
  if(recentSocialNotifications.size>80){
    for(const [key,at] of recentSocialNotifications){
      if(now-at>60000)recentSocialNotifications.delete(key);
    }
  }
  const item={title,body,avatar,kind,action,sound,target,dedupeKey};
  state.socialNotificationQueue.push(item);
  if(state.socialNotificationQueue.length>6)state.socialNotificationQueue.shift();
  try{
    window.dispatchEvent(new CustomEvent('avesso:notification',{detail:{kind,title,body,avatar,target,dedupeKey,createdAt:now}}));
    if(typeof navigator.setAppBadge==='function')navigator.setAppBadge(1).catch(()=>{});
  }catch{}
  browserNotify(item);
  runSocialNotificationQueue();
}
const ONBOARDING_VERSION=1;
const ONBOARDING_STEPS=['BEM-VINDO','IDENTIDADE','MAPA','PESSOAS','PREFERÊNCIAS','PRONTO'];
const onboardingState={step:0,force:false,draft:null,people:null};
function onboardingNeeded(){return Boolean(state.profile?.id&&(!state.profile.onboarding_completed_at||Number(state.profile.onboarding_version||0)<ONBOARDING_VERSION));}
function onboardingDraft(){return{avatar_url:state.profile?.avatar_url||'',display_name:state.profile?.display_name||'',status_message:state.profile?.status_message||'',bio:state.profile?.bio||'',world_mode:state.world.preferences?.participation_mode||'world'};}
function ensureOnboardingDialog(){let d=$('#avesso-onboarding-dialog');if(d)return d;d=document.createElement('dialog');d.id='avesso-onboarding-dialog';d.className='avesso-onboarding-dialog';d.setAttribute('aria-label','Introdução ao AVESSO');d.innerHTML='<div id="avesso-onboarding-content"></div>';document.body.appendChild(d);d.addEventListener('cancel',e=>{e.preventDefault();closeOnboardingLater();});return d;}
function onboardingFrame(body,{next='continuar',back=true,skip=true,final=false}={}){const s=onboardingState.step;const dots=ONBOARDING_STEPS.map((_,i)=>`<span class="${i===s?'active':i<s?'done':''}">${i<s?'✓':i+1}</span>`).join('');return`<div class="onboarding-shell"><header><div><span>AVESSO // PRIMEIRA ENTRADA</span><small>${s+1}/${ONBOARDING_STEPS.length} · ${escapeHtml(ONBOARDING_STEPS[s])}</small></div><button data-onboarding-later aria-label="Continuar depois">×</button></header><div class="onboarding-progress">${dots}</div><main>${body}</main><footer><div>${skip?'<button class="text" data-onboarding-skip>pular introdução</button>':''}</div><div>${back?'<button data-onboarding-back>← voltar</button>':''}<button class="primary" data-onboarding-next>${escapeHtml(final?'entrar no AVESSO':next)} →</button></div></footer></div>`;}
function renderOnboarding(){const h=$('#avesso-onboarding-content');if(!h)return;const d=onboardingState.draft||onboardingDraft();let body='';if(onboardingState.step===0){body=`<section class="onboarding-welcome"><i>◒</i><span class="section-code">BEM-VINDO AO OUTRO LADO</span><h1>Uma rede social que tenta lembrar que você é uma pessoa.</h1><p>Conversa, presença e identidade sem ranking público de popularidade ou obrigação de virar marca pessoal.</p><div class="onboarding-principles"><article><b>SEM PÓDIO</b><small>seguidores não viram placar</small></article><article><b>COM CONTEXTO</b><small>respostas, recados e conversa</small></article><article><b>SEU CANTO</b><small>perfil, álbum, música e Stories</small></article></div></section>`;h.innerHTML=onboardingFrame(body,{back:false,next:'começar'});}else if(onboardingState.step===1){const avatars=AVATAR_OPTIONS.map(([label,url,kind])=>`<button class="onboarding-avatar ${d.avatar_url===url?'active':''}" data-onboarding-avatar="${escapeAttr(url)}" aria-pressed="${d.avatar_url===url}"><img src="${escapeAttr(avatarAssetUrl(url))}" alt="${escapeAttr(label)}"><small>${escapeHtml(label)} · ${escapeHtml(kind)}</small></button>`).join('');body=`<section class="onboarding-copy"><span class="section-code">01 // SUA IDENTIDADE</span><h1>Escolha seu avatar e termine seu perfil.</h1><p>Seu @${escapeHtml(state.profile.handle)} continua estável. Avatar, nome, status e bio podem ser alterados depois.</p></section><div class="onboarding-avatar-grid">${avatars}</div><div class="onboarding-form"><label>NOME EXIBIDO<input id="onboarding-name" maxlength="80" value="${escapeAttr(d.display_name)}"></label><label>STATUS<input id="onboarding-status" maxlength="140" value="${escapeAttr(d.status_message)}" placeholder="online, mas discutivelmente disponível"></label><label class="wide">BIO<textarea id="onboarding-bio" maxlength="300">${escapeHtml(d.bio)}</textarea></label></div>`;h.innerHTML=onboardingFrame(body);}else if(onboardingState.step===2){const places=[['◒','Feed','publicações e conversas'],['◌','Sem resposta','quem ainda não recebeu atenção'],['⌂','Praça','chat público em tempo real'],['⌁','Habitantes','personagens do mundo AVESSO'],['♛','Torre','eventos do Rei'],['↔','Amigos & Cúmplices','amizades e mensagens'],['◎','Meu Canto','perfil, álbum, recados e música'],['↻','Virar no feed','repost/releitura sem roubar autoria']];body=`<section class="onboarding-copy"><span class="section-code">02 // MAPA</span><h1>O AVESSO tem lugares, não só abas.</h1><p>Você não precisa decorar tudo. Isto só evita a experiência tradicional de entrar num produto e receber “boa sorte”.</p></section><div class="onboarding-map">${places.map(x=>`<article><i>${x[0]}</i><div><b>${x[1]}</b><small>${x[2]}</small></div></article>`).join('')}</div>`;h.innerHTML=onboardingFrame(body);}else if(onboardingState.step===3){body=`<section class="onboarding-copy"><span class="section-code">03 // PRIMEIRAS PESSOAS</span><h1>Uma rede vazia é só um formulário com autoestima.</h1><p>Adicionar alguém é opcional. Pessoas não são colecionáveis, apesar do esforço de décadas da internet.</p></section><div id="onboarding-people" class="onboarding-people"><p>procurando pessoas...</p></div>`;h.innerHTML=onboardingFrame(body);loadOnboardingPeople();}else if(onboardingState.step===4){const modes=[['observer','OBSERVADOR','personagens mantêm distância'],['world','MUNDO','visitas e acontecimentos ativos'],['chaos','CAOS','404 pode interagir pessoalmente']];const perm=!('Notification'in window)?'indisponível':Notification.permission;body=`<section class="onboarding-copy"><span class="section-code">04 // CONTROLE</span><h1>Escolha quanto do AVESSO chega até você.</h1><p>O modo do mundo é reversível. Personagens nunca recebem sua senha ou mensagens privadas.</p></section><div class="onboarding-world">${modes.map(x=>`<button class="${d.world_mode===x[0]?'active':''}" data-onboarding-world="${x[0]}"><b>${x[1]}</b><small>${x[2]}</small></button>`).join('')}</div><section class="onboarding-notifications"><div><b>NOTIFICAÇÕES // ${escapeHtml(String(perm).toUpperCase())}</b><p>Servem para mensagens, pedidos, respostas, reações, Stories e recados. São opcionais.</p></div>${perm==='default'?'<button class="primary" data-onboarding-notifications>ativar notificações</button>':perm==='granted'?'<strong>✓ ativas</strong>':'<small>Você pode continuar sem elas.</small>'}</section>`;h.innerHTML=onboardingFrame(body);}else{const av=d.avatar_url?`<img src="${escapeAttr(avatarAssetUrl(d.avatar_url))}" alt="">`:avatarHtml('',d.display_name);body=`<section class="onboarding-ready"><div>${av}</div><span class="section-code">CONFIGURAÇÃO CONCLUÍDA</span><h1>${escapeHtml(d.display_name||state.profile.display_name)}, seu Canto está pronto.</h1><p>Você já sabe onde conversar, encontrar pessoas e ajustar o nível de interferência do mundo.</p><blockquote>Nenhum algoritmo prometeu transformar você em marca pessoal. Pode entrar.</blockquote></section>`;h.innerHTML=onboardingFrame(body,{skip:false,final:true});}bindOnboarding();}
function bindOnboarding(){const h=$('#avesso-onboarding-content');h.querySelector('[data-onboarding-later]')?.addEventListener('click',closeOnboardingLater);h.querySelector('[data-onboarding-skip]')?.addEventListener('click',()=>completeOnboarding(true));h.querySelector('[data-onboarding-back]')?.addEventListener('click',()=>{if(onboardingState.step){onboardingState.step--;renderOnboarding();}});h.querySelector('[data-onboarding-next]')?.addEventListener('click',onboardingNext);[...h.querySelectorAll('[data-onboarding-avatar]')].forEach(b=>b.onclick=()=>{onboardingState.draft.avatar_url=b.dataset.onboardingAvatar;[...h.querySelectorAll('[data-onboarding-avatar]')].forEach(x=>x.classList.toggle('active',x===b));});[...h.querySelectorAll('[data-onboarding-world]')].forEach(b=>b.onclick=()=>{onboardingState.draft.world_mode=b.dataset.onboardingWorld;[...h.querySelectorAll('[data-onboarding-world]')].forEach(x=>x.classList.toggle('active',x===b));});h.querySelector('[data-onboarding-notifications]')?.addEventListener('click',async e=>{e.currentTarget.disabled=true;await requestBrowserNotifications();renderOnboarding();});}
function captureOnboardingIdentity(){const name=String($('#onboarding-name')?.value||'').replace(/[\u0000-\u001F\u007F]/g,'').trim().slice(0,80);if(!name){toast('Escolha um nome exibido.');$('#onboarding-name')?.focus();return false;}Object.assign(onboardingState.draft,{display_name:name,status_message:String($('#onboarding-status')?.value||'').slice(0,140),bio:String($('#onboarding-bio')?.value||'').slice(0,300)});return true;}
async function onboardingNext(){if(onboardingState.step===1&&!captureOnboardingIdentity())return;if(onboardingState.step===5)return completeOnboarding(false);onboardingState.step=Math.min(5,onboardingState.step+1);renderOnboarding();}
function openOnboarding({force=false}={}){if(!state.profile?.id)return;onboardingState.force=force;onboardingState.step=0;onboardingState.draft=onboardingDraft();onboardingState.people=null;const dialog=ensureOnboardingDialog();renderOnboarding();document.body.classList.add('avesso-onboarding-open');openCompatDialog(dialog);}
function closeOnboardingLater(){closeCompatDialog($('#avesso-onboarding-dialog'));document.body.classList.remove('avesso-onboarding-open');if(!onboardingState.force)toast('Introdução pausada. Ela volta na próxima entrada.');}
function maybeOpenOnboarding(){if(onboardingNeeded())setTimeout(()=>openOnboarding(),180);}

async function loadOnboardingPeople(){const host=$('#onboarding-people');if(!host)return;if(onboardingState.people)return renderOnboardingPeople();const [{data:people,error},{data:rels}]=await Promise.all([supabase.from('profiles').select('id,display_name,handle,avatar_url,status_message').neq('id',state.profile.id).order('created_at',{ascending:true}).limit(8),supabase.from('friendships').select('id,requester_id,addressee_id,status').or(`requester_id.eq.${state.profile.id},addressee_id.eq.${state.profile.id}`).limit(100)]);if(error){host.innerHTML='<p>Não consegui carregar sugestões agora. Você pode continuar normalmente.</p>';return;}const by={};for(const r of rels||[]){by[r.requester_id===state.profile.id?r.addressee_id:r.requester_id]=r;}onboardingState.people=(people||[]).map(p=>({...p,friendship:by[p.id]||null}));renderOnboardingPeople();}
function renderOnboardingPeople(){const host=$('#onboarding-people');if(!host)return;const rows=onboardingState.people||[];if(!rows.length){host.innerHTML='<p>Você chegou cedo. Ainda não há outras pessoas para sugerir.</p>';return;}host.innerHTML=rows.map(p=>{const pending=p.friendship?.status==='pending',accepted=p.friendship?.status==='accepted';return`<article><div>${avatarHtml(p.avatar_url,p.display_name)}</div><span><b>${escapeHtml(p.display_name)}</b><small>@${escapeHtml(p.handle)}</small><em>${escapeHtml(p.status_message||'sem status')}</em></span><button data-onboarding-connect="${p.id}" ${pending||accepted?'disabled':''}>${accepted?'amigo':pending?'pendente':'adicionar'}</button></article>`;}).join('');[...host.querySelectorAll('[data-onboarding-connect]')].forEach(b=>b.onclick=()=>onboardingConnect(b));}
async function onboardingConnect(button){const userId=button.dataset.onboardingConnect;if(!userId||button.disabled)return;button.disabled=true;button.textContent='enviando...';const {data,error}=await supabase.from('friendships').insert({requester_id:state.profile.id,addressee_id:userId,status:'pending'}).select('id').single();if(error){if(String(error.code)==='23505'){button.textContent='pendente';return;}button.disabled=false;button.textContent='adicionar';return rateLimitToast(error,'Não foi possível enviar o pedido.');}button.textContent='pedido enviado';dispatchPush('friend_request',data?.id);const p=onboardingState.people?.find(x=>x.id===userId);if(p)p.friendship={status:'pending'};}
async function completeOnboarding(skip=false){const h=$('#avesso-onboarding-content');[...(h?.querySelectorAll('button')||[])].forEach(b=>b.disabled=true);const now=new Date().toISOString();if(!skip){const d=onboardingState.draft||onboardingDraft();const mode=['observer','world','chaos'].includes(d.world_mode)?d.world_mode:'world';const worldPatch={participation_mode:mode,allow_post_interference:mode==='chaos',allow_profile_interference:mode==='chaos',allow_character_visits:mode!=='observer'};const {data:worldData,error:worldError}=await supabase.from('user_world_preferences').upsert({user_id:state.profile.id,...worldPatch},{onConflict:'user_id'}).select().single();if(worldError){renderOnboarding();return toast('Não consegui salvar a preferência do mundo.');}state.world.preferences=worldData||{...state.world.preferences,...worldPatch};const patch={avatar_url:d.avatar_url||null,display_name:String(d.display_name||state.profile.display_name).trim().slice(0,80),status_message:String(d.status_message||'').slice(0,140),bio:String(d.bio||'').slice(0,300),onboarding_version:ONBOARDING_VERSION,onboarding_completed_at:now,updated_at:now};const {data,error}=await supabase.from('profiles').update(patch).eq('id',state.profile.id).select().single();if(error){renderOnboarding();return toast('Não consegui salvar sua introdução.');}state.profile=data;await supabase.auth.updateUser({data:{display_name:data.display_name}}).catch(()=>{});}else{const {data,error}=await supabase.from('profiles').update({onboarding_version:ONBOARDING_VERSION,onboarding_completed_at:now,updated_at:now}).eq('id',state.profile.id).select().single();if(error){renderOnboarding();return toast('Não consegui registrar sua escolha.');}state.profile=data;}$('#nav-name').innerHTML=identityNameHtml(state.profile.id,state.profile.display_name,'nav-identity-name');$('#nav-handle').textContent='@'+state.profile.handle;renderNavAvatar();applyAppWallpaper();closeCompatDialog($('#avesso-onboarding-dialog'));document.body.classList.remove('avesso-onboarding-open');onboardingState.force=false;if(state.tab==='profile')renderProfile();setTimeout(()=>handleAvessoDeepLink().catch(()=>{}),80);toast(skip?'Introdução concluída. Você pode revê-la no Meu Canto.':'Seu Canto está pronto. Bem-vindo ao AVESSO.');}

function runSocialNotificationQueue(){
  if(state.socialNotificationBusy)return;
  const item=state.socialNotificationQueue.shift();if(!item)return;
  state.socialNotificationBusy=true;
  const host=ensureSocialNotifyHost();
  const card=document.createElement('button');
  card.type='button';card.className='social-notification';
  card.innerHTML=`${item.avatar?`<span class="social-notification-avatar"><img src="${escapeAttr(item.avatar)}" alt=""></span>`:''}<span><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.body)}</small></span><i>×</i>`;
  host.appendChild(card);
  const dismiss=()=>{card.classList.remove('show');card.classList.add('hide');setTimeout(()=>{card.remove();state.socialNotificationBusy=false;runSocialNotificationQueue();},430);};
  card.onclick=()=>{dismiss();if(typeof item.action==='function')item.action();};
  requestAnimationFrame(()=>requestAnimationFrame(()=>card.classList.add('show')));
  if(item.sound!==false)playUiSound(item.kind==='friend'?'friend':item.kind==='attention'?'attention':item.kind==='online'?'online':item.kind==='guestbook'?'guestbook':'message');
  setTimeout(dismiss,5000);
}
const NOW_PLAYING_TTL_MS=35000;
function nowPlayingView(profile){
  if(!profile?.listening_visible||!profile.now_playing_title)return null;
  if(!profile.now_playing_manual){
    if(!profile.now_playing_updated_at)return null;
    const age=Date.now()-new Date(profile.now_playing_updated_at).getTime();
    if(!Number.isFinite(age)||age>NOW_PLAYING_TTL_MS)return null;
  }
  return {
    title:String(profile.now_playing_title||'').slice(0,180),
    artist:String(profile.now_playing_artist||'').slice(0,180),
    source:String(profile.now_playing_source||'').slice(0,80),
    url:String(profile.now_playing_url||'').slice(0,1000)
  };
}
function nowPlayingHtml(profile,{compact=false}={}){
  const np=nowPlayingView(profile);
  if(!np)return'';
  const label=np.artist?`${np.title} — ${np.artist}`:np.title;
  const content=`<span class="now-playing-eq" aria-hidden="true"><i></i><i></i><i></i></span><span><b>♫ ouvindo agora</b><small>${escapeHtml(label)}${np.source?` · ${escapeHtml(np.source)}`:''}</small></span>`;
  return np.url
    ?`<a class="now-playing-status ${compact?'compact':''}" href="${escapeAttr(np.url)}" target="_blank" rel="noopener noreferrer">${content}</a>`
    :`<div class="now-playing-status ${compact?'compact':''}">${content}</div>`;
}
function chatNowPlayingHtml(profile,{compact=false}={}){
  if(profile?.chat_listening_visible===false)return'';
  return nowPlayingHtml(profile,{compact});
}
function syncPresenceCompanionConfig(){
  if(!state.profile)return;
  window.postMessage({
    type:'AVESSO_PRESENCE_CONFIG',
    shareContext:Boolean(state.profile.ai_browser_context_visible)
  },location.origin);
  window.postMessage({type:'AVESSO_PRESENCE_REQUEST'},location.origin);
}
function refreshOwnNowPlayingPreview(){
  const host=$('#profile-now-playing-preview');
  if(!host)return;
  host.innerHTML=nowPlayingHtml(state.profile)||'<div class="now-playing-empty">nada detectado agora. o silêncio também tem presença.</div>';
  const hero=$('#profile-hero-listening');
  if(hero)hero.innerHTML=nowPlayingHtml(state.profile);
  const bridge=$('#listening-bridge-status');
  if(bridge)bridge.textContent=state.presenceBridgeSeen?`PONTE ATIVA${state.presenceBridgeVersion?' // v'+state.presenceBridgeVersion:''} // recebendo do navegador`:'PONTE AUSENTE // site sozinho não consegue ler outras abas ou apps';
}
async function saveListeningPrivacy(){
  if(!state.profile?.id)return;
  const visible=Boolean($('#listening-visible')?.checked);
  const chatVisible=Boolean($('#chat-listening-visible')?.checked);
  const patch={
    listening_visible:visible,
    chat_listening_visible:chatVisible,
    updated_at:new Date().toISOString()
  };
  if(!visible){
    Object.assign(patch,{now_playing_title:null,now_playing_artist:null,now_playing_source:null,now_playing_url:null,now_playing_updated_at:null,now_playing_manual:false});
  }
  const {data,error}=await supabase.from('profiles').update(patch).eq('id',state.profile.id).select().single();
  if(error)return toast('A privacidade do som tropeçou no banco.');
  state.profile=data;
  refreshOwnNowPlayingPreview();
  if(visible)window.postMessage({type:'AVESSO_PRESENCE_REQUEST'},location.origin);
  toast(visible?(chatVisible?'“Ouvindo agora” visível também nas conversas.':'Música visível no Canto e escondida nas conversas.'):'“Ouvindo agora” oculto. Ninguém precisa saber de tudo.');
}
async function pushNowPlaying(payload){
  if(!state.profile?.id||!state.profile.listening_visible)return;
  const clean=payload&&payload.title?{
    title:String(payload.title||'').trim().slice(0,180),
    artist:String(payload.artist||'').trim().slice(0,180),
    source:String(payload.source||'').trim().slice(0,80),
    url:String(payload.url||'').trim().slice(0,1000)
  }:null;
  const signature=clean?JSON.stringify(clean):'';
  const changed=signature!==state.lastNowPlayingSignature;
  if(!changed&&state.profile.now_playing_updated_at&&Date.now()-new Date(state.profile.now_playing_updated_at).getTime()<22000)return;
  state.lastNowPlayingSignature=signature;
  clearTimeout(state.nowPlayingPushTimer);
  state.nowPlayingPushTimer=setTimeout(async()=>{
    const patch=clean?{
      now_playing_title:clean.title,
      now_playing_artist:clean.artist||null,
      now_playing_source:clean.source||null,
      now_playing_url:clean.url||null,
      now_playing_updated_at:new Date().toISOString(),
      now_playing_manual:false,
      updated_at:new Date().toISOString()
    }:{
      now_playing_title:null,now_playing_artist:null,now_playing_source:null,now_playing_url:null,now_playing_updated_at:null,now_playing_manual:false,updated_at:new Date().toISOString()
    };
    const {data,error}=await supabase.from('profiles').update(patch).eq('id',state.profile.id).select().single();
    if(error)return;
    state.profile=data;
    refreshOwnNowPlayingPreview();
    if(changed&&clean){
      maybeAqueleReaction('music_changed',{
        music_title:clean.title,
        artist:clean.artist,
        source:clean.source
      },{chance:.52,cooldown:6*60*1000});
    }
  },260);
}
async function saveManualNowPlaying(){
  const input=$('#manual-now-playing-url');
  const raw=String(input?.value||'').trim();
  const parsed=parseExternalMediaLink(raw);
  if(!parsed)return toast('Cole um link válido do YouTube ou Spotify.');
  const metadata=await resolveMediaMetadata(parsed.canonical||raw);
  const title=metadata?.title||`${parsed.provider||'música'} sem título detectado`;
  const patch={
    listening_visible:true,
    now_playing_title:title,
    now_playing_artist:metadata?.author||null,
    now_playing_source:metadata?.provider||parsed.provider||null,
    now_playing_url:parsed.canonical||raw,
    now_playing_updated_at:new Date().toISOString(),
    now_playing_manual:true,
    updated_at:new Date().toISOString()
  };
  const {data,error}=await supabase.from('profiles').update(patch).eq('id',state.profile.id).select().single();
  if(error)return toast('O status musical caiu no meio do caminho.');
  state.profile=data;
  if($('#listening-visible'))$('#listening-visible').checked=true;
  refreshOwnNowPlayingPreview();
  toast('Ouvindo agora atualizado. Até o detector acordar, este link manda.');
}
async function stopNowPlayingStatus(){
  if(!state.profile?.id)return;
  const {data,error}=await supabase.from('profiles').update({
    now_playing_title:null,
    now_playing_artist:null,
    now_playing_source:null,
    now_playing_url:null,
    now_playing_updated_at:null,
    now_playing_manual:false,
    updated_at:new Date().toISOString()
  }).eq('id',state.profile.id).select().single();
  if(error)return toast('Nem parar de ouvir deveria ser tão burocrático.');
  state.profile=data;
  state.lastNowPlayingSignature='';
  if($('#manual-now-playing-url'))$('#manual-now-playing-url').value='';
  refreshOwnNowPlayingPreview();
  updateOwnListeningInChat();
  toast('Status musical encerrado.');
}
function updateOwnListeningInChat(){
  const option=$('#dm-show-listening');
  if(option)option.checked=state.profile?.chat_listening_visible!==false;
}
window.addEventListener('message',event=>{
  if(event.source!==window||event.origin!==location.origin)return;
  if(event.data?.type==='AVESSO_NOW_PLAYING'){
    state.presenceBridgeSeen=true;
    if(!state.presenceBridgeVersion&&!state.presenceBridgeWarned){
      state.presenceBridgeWarned=true;
      setTimeout(()=>{
        if(state.presenceBridgeSeen&&!state.presenceBridgeVersion){
          toast('AVESSO Presence antiga detectada. Recarregue a extensão para a versão 0.3.0; a internet não atualiza extensão local por telepatia.');
        }
      },1200);
    }
    refreshOwnNowPlayingPreview();
    pushNowPlaying(event.data.payload||null);
    if(state.chatWindowOpen)updateOwnListeningInChat();
    return;
  }
  if(event.data?.type==='AVESSO_PRESENCE_HELLO'){
    state.presenceBridgeSeen=true;
    state.presenceBridgeVersion=String(event.data.version||'').slice(0,24);
    refreshOwnNowPlayingPreview();
    return;
  }
  if(event.data?.type==='AVESSO_CONTEXT_EVENT'){
    state.browserContextBridgeSeen=true;
    const context=event.data.context||{};
    if(!state.profile?.ai_browser_context_visible)return;
    const host=String(context.host||'').slice(0,120);
    const tabTitle=String(context.title||'').slice(0,180);
    if(!host&&!tabTitle)return;
    maybeAqueleReaction('browser_tab_changed',{
      host,
      tab_title:tabTitle,
      audible:Boolean(context.audible)
    },{chance:.30,cooldown:6*60*1000});
  }
});

async function saveAIBrowserContextVisibility(){
  if(!state.profile?.id)return;
  const enabled=Boolean($('#ai-browser-context-visible')?.checked);
  const {data,error}=await supabase.from('profiles').update({
    ai_browser_context_visible:enabled,
    updated_at:new Date().toISOString()
  }).eq('id',state.profile.id).select().single();
  if(error)return toast('A configuração do observador caiu atrás da cortina.');
  state.profile=data;
  syncPresenceCompanionConfig();
  const status=$('#ai-browser-context-status');
  if(status)status.textContent=enabled
    ?'ATIVO // contexto mínimo liberado'
    :'DESLIGADO // só enxerga o que acontece dentro do AVESSO';
  const card=$('.ai-context-card');
  if(card){card.classList.toggle('enabled',enabled);card.classList.toggle('disabled',!enabled);}
  const flag=$('.ai-context-switch em');if(flag)flag.textContent=enabled?'ON':'OFF';
  toast(enabled?'Aquele pode notar trocas de aba. Não ganhou raio-X, felizmente.':'Contexto de outras abas desligado.');
}

function awayThresholdMs(profile){
  const minutes=Number(profile?.away_after_minutes);
  if(minutes===0)return Infinity;
  return (Number.isFinite(minutes)&&[5,10,15,20,30].includes(minutes)?minutes:10)*60*1000;
}
function presenceView(profile){
  if(!profile)return{mode:'offline',label:'offline'};
  if(profile.presence_mode==='invisible')return{mode:'offline',label:'offline'};
  const now=Date.now();
  const seen=profile.last_seen?new Date(profile.last_seen).getTime():0;
  const age=seen?now-seen:Infinity;
  const onlineUntil=profile.online_until?new Date(profile.online_until).getTime():0;
  const leaseOnline=Number.isFinite(onlineUntil)&&onlineUntil>now;
  const legacyGrace=!profile.online_until&&age<60000;
  // Histerese: falha transitória de heartbeat não derruba para offline.
  // Offline intencional grava online_until <= last_seen e não ganha graça.
  const intentionalOffline=onlineUntil&&seen&&onlineUntil<=seen;
  const leaseGrace=!intentionalOffline&&onlineUntil&&now-onlineUntil<90000;
  if(!leaseOnline&&!legacyGrace&&!leaseGrace)return{mode:'offline',label:'offline'};
  if(profile.presence_mode==='away')return{mode:'away',label:'ausente'};
  if(Number(profile.away_after_minutes)===0)return{mode:'online',label:'online'};
  return age<awayThresholdMs(profile)?{mode:'online',label:'online'}:{mode:'away',label:'ausente'};
}
async function saveAwayAfterMinutes(value){
  const away_after_minutes=Number(value);
  if(![0,5,10,15,20,30].includes(away_after_minutes)||!state.profile?.id)return;
  const {data,error}=await supabase.from('profiles').update({away_after_minutes,updated_at:new Date().toISOString()}).eq('id',state.profile.id).select().single();
  if(error)return toast('A ausência automática se perdeu no caminho.');
  state.profile=data;
  renderOnlineFriendsDock();
  toast(away_after_minutes===0?'Ausência automática desligada. Você escolheu o modo fantasma persistente.':`Ausente após ${away_after_minutes} minutos sem atividade.`);
}
async function setPresenceMode(mode){
  if(!['online','away','invisible'].includes(mode)||!state.profile)return;
  const {data,error}=await supabase.from('profiles').update({presence_mode:mode,last_seen:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',state.profile.id).select().single();
  if(error)return toast('Seu estado social entrou em estado quântico.');
  state.profile=data;startPresenceHeartbeat();
  const sel=$('#presence-mode-select');if(sel)sel.value=mode;
  const profileSel=$('#profile-presence');if(profileSel)profileSel.value=mode;
  toast(mode==='invisible'?'Você ficou invisível. Parabéns por redescobrir o MSN.':mode==='away'?'Ausente. Presente o suficiente para configurar isso.':'Online. A internet foi avisada.');
}
function presenceLeasePatch(){
  const now=Date.now();
  return {
    online_until:new Date(now+75000).toISOString(),
    updated_at:new Date(now).toISOString()
  };
}
function markPresenceActivity({force=false}={}){
  if(!state.profile?.id||state.profile.presence_mode==='invisible')return;
  const now=Date.now();
  if(!force&&now-state.lastPresenceActivityAt<30000)return;
  state.lastPresenceActivityAt=now;
  const patch={
    last_seen:new Date(now).toISOString(),
    online_until:new Date(now+75000).toISOString(),
    updated_at:new Date(now).toISOString()
  };
  state.profile={...state.profile,...patch};
  supabase.from('profiles').update(patch).eq('id',state.profile.id).then(()=>{});
}
async function markPresenceOffline({keepalive=false}={}){
  const profileId=state.profile?.id;
  if(!profileId)return;
  const now=new Date().toISOString();
  const patch={last_seen:now,online_until:new Date(Date.now()-1000).toISOString(),updated_at:now};
  if(keepalive&&state.session?.access_token){
    try{
      fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(profileId)}`,{
        method:'PATCH',
        keepalive:true,
        headers:{
          apikey:SUPABASE_PUBLISHABLE_KEY,
          Authorization:`Bearer ${state.session.access_token}`,
          'Content-Type':'application/json',
          Prefer:'return=minimal'
        },
        body:JSON.stringify(patch)
      }).catch(()=>{});
      return;
    }catch{}
  }
  try{await supabase.from('profiles').update(patch).eq('id',profileId);}catch{}
}
function startPresenceHeartbeat(){
  clearInterval(state.presenceTimer);
  if(!state.profile?.id)return;
  const beat=()=>{
    if(document.hidden)return;
    if(!state.profile||state.profile.presence_mode==='invisible')return;
    const patch=presenceLeasePatch();
    state.profile={...state.profile,...patch};
    supabase.from('profiles').update(patch).eq('id',state.profile.id).then(()=>{});
  };
  beat();
  state.presenceTimer=setInterval(beat,25000);
}
document.addEventListener('visibilitychange',()=>{
  if(!state.profile)return;
  if(document.hidden){
    autoMinimizeChat();
    return;
  }
  markPresenceActivity({force:true});
  startPresenceHeartbeat();
  pollDirectInbox();
  if(state.world.pendingAquele){
    const payload=state.world.pendingAquele;
    state.world.pendingAquele=null;
    setTimeout(()=>deliverAqueleReaction(payload),700);
  }
  if(state.pendingAttentionPeerId){
    const peerId=state.pendingAttentionPeerId;
    state.pendingAttentionPeerId=null;
    openChatWindow(peerId,{keepMinimized:false}).then(()=>{
      state.chatWindowMinimized=false;
      const win=ensureChatWindow();
      win.classList.remove('minimized','hidden','docked-minimized');
      applyChatGeometry();
      triggerChatNudge(peerId);
      triggerScreenNudge();
      playUiSound('attention');
    });
  }
});
window.addEventListener('blur',()=>{if(state.profile)autoMinimizeChat();});
// Não marcamos offline em pagehide/beforeunload: refresh também dispara esses eventos.
 // O lease curto expira sozinho se a aba realmente fechar; logout explícito continua imediato.
['pointerdown','keydown','touchstart'].forEach(type=>document.addEventListener(type,()=>markPresenceActivity(),{passive:true}));
window.addEventListener('focus',()=>markPresenceActivity({force:true}));
const PHOTO_REACTIONS=[
  ['nao_foi_horrivel','♥','não foi horrível'],
  ['eu_vi','◉','eu vi'],
  ['pixel_aprovado','▣','pixel aprovado'],
  ['quase_arte','✦','quase arte']
];
function publicAlbumUrl(path){
  if(!path)return '';
  if(state.albumUrlCache[path])return state.albumUrlCache[path];
  const url=supabase.storage.from('avesso-albums').getPublicUrl(path).data.publicUrl;
  state.albumUrlCache[path]=url;
  return url;
}
function warmAlbumImages(urls=[]){
  urls.slice(0,16).forEach((url,index)=>{
    if(!url||state.albumPreloaded[url])return;
    const img=new Image();
    img.decoding='async';
    if(index<6)img.fetchPriority='high';
    img.src=url;
    state.albumPreloaded[url]=true;
  });
}
function guestbookImageUrl(path){return supabase.storage.from('avesso-recados').getPublicUrl(path).data.publicUrl;}
function richText(value=''){
  const escaped=escapeHtml(value).replace(/\n/g,'<br>');
  // Segurança (XSS armazenado nos recados): escapeHtml não escapa aspas,
  // então a URL capturada NUNCA pode ir crua para dentro de href="...":
  // https://a"onmouseover="alert(1) quebrava o atributo e criava handler.
  // Defesa dupla: a regex exclui aspas/backtick da URL e o href passa por
  // escapeAttr. O &amp; do texto escapado volta a & antes do escapeAttr
  // para nao duplicar a entidade em URLs com query (?a=1&b=2).
  return escaped.replace(/(https?:\/\/[^\s<>"'`]+)/g,url=>'<a class="guestbook-link" href="'+escapeAttr(url.replaceAll('&amp;','&'))+'" target="_blank" rel="noopener noreferrer">'+url+'</a>');
}
// Ganchos mínimos de regressão (funções puras) para tests/security.spec.js.
globalThis.__avessoRichText=richText;
globalThis.__avessoEscapeLikePattern=escapeLikePattern;
globalThis.__avessoEscapePostgrestOrLike=escapePostgrestOrLike;
function safeFileName(name='arquivo'){return name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/-+/g,'-').slice(-90)||'arquivo';}

async function loadBlockedPeers(){
  if(!state.profile?.id)return;
  const {data,error}=await supabase.from('blocks').select('blocked_id').eq('blocker_id',state.profile.id);
  if(error){state.blockedPeers={};return;}
  state.blockedPeers=Object.fromEntries((data||[]).map(row=>[row.blocked_id,true]));
}
function isPeerBlocked(peerId){return Boolean(peerId&&state.blockedPeers?.[peerId]);}

async function loadMutedPeers(){
  if(!state.profile?.id)return;
  const {data}=await supabase.from('mutes').select('muted_id').eq('muter_id',state.profile.id);
  state.mutedPeers=Object.fromEntries((data||[]).map(row=>[row.muted_id,true]));
}
function isPeerMuted(peerId){return Boolean(peerId&&state.mutedPeers?.[peerId]);}
async function toggleMutePeer(peerId){
  if(!peerId)return false;
  const muted=isPeerMuted(peerId);
  const result=muted
    ?await supabase.from('mutes').delete().eq('muter_id',state.profile.id).eq('muted_id',peerId)
    :await supabase.from('mutes').insert({muter_id:state.profile.id,muted_id:peerId});
  if(result.error){toast('O botão de silêncio fez barulho no banco. Tente de novo.');return muted;}
  if(muted)delete state.mutedPeers[peerId];else state.mutedPeers[peerId]=true;
  toast(muted?'Contato desmutado. Os bipes voltaram ao mercado.':'Contato mutado. Mensagens chegam, sua paz fica menos negociável.');
  if(state.chatWindowOpen&&state.directPeerId===peerId)openChatWindow(peerId,{keepMinimized:true});
  return !muted;
}
async function saveChatListeningVisibility(visible){
  if(!state.profile?.id)return;
  const {data,error}=await supabase.from('profiles').update({
    chat_listening_visible:Boolean(visible),
    updated_at:new Date().toISOString()
  }).eq('id',state.profile.id).select().single();
  if(error)return toast('A música se recusou a respeitar a cortina.');
  state.profile=data;
  const profileToggle=$('#chat-listening-visible');
  if(profileToggle)profileToggle.checked=Boolean(visible);
  toast(visible?'Música visível nas conversas.':'Música escondida nas conversas.');
}
async function saveQuickChatStatus(){
  if(!state.profile?.id)return;
  const input=$('#dm-status-message');
  const status_message=String(input?.value||'').replace(/[\u0000-\u001F\u007F]/g,'').trim().slice(0,140);
  const {data,error}=await supabase.from('profiles').update({
    status_message,
    updated_at:new Date().toISOString()
  }).eq('id',state.profile.id).select().single();
  if(error)return toast('O status entrou em crise de identidade.');
  state.profile=data;
  toast(status_message?'Status salvo. Agora ele pode ser julgado em silêncio.':'Status removido.');
}
function applyChatAppearance({theme=state.profile?.chat_theme||'bbs_cyan',wallpaper=state.profile?.chat_wallpaper||'none'}={}){
  const win=$('#dm-floating-window');
  if(!win)return;
  CHAT_THEMES.forEach(([id])=>win.classList.remove(`theme-${id}`));
  win.classList.add(chatThemeClass(theme));
  win.style.setProperty('--dm-chat-wallpaper',chatWallpaperCss(wallpaper));
  win.dataset.chatTheme=theme;
  win.dataset.chatWallpaper=wallpaper;
  win.querySelectorAll('[data-chat-theme]').forEach(b=>b.classList.toggle('active',b.dataset.chatTheme===theme));
  win.querySelectorAll('[data-chat-wallpaper]').forEach(b=>b.classList.toggle('active',b.dataset.chatWallpaper===wallpaper));
}
async function setChatTheme(theme){
  if(!CHAT_THEMES.some(x=>x[0]===theme)||!state.profile?.id)return;
  const previous=state.profile.chat_theme||'bbs_cyan';
  state.profile={...state.profile,chat_theme:theme};
  applyChatAppearance({theme,wallpaper:state.profile.chat_wallpaper||'none'});
  const {data,error}=await supabase.from('profiles').update({chat_theme:theme,updated_at:new Date().toISOString()}).eq('id',state.profile.id).select().single();
  if(error){
    state.profile={...state.profile,chat_theme:previous};
    applyChatAppearance({theme:previous,wallpaper:state.profile.chat_wallpaper||'none'});
    return toast('A tinta digital derramou antes de chegar na janela.');
  }
  state.profile=data;
  applyChatAppearance();
}
async function setChatWallpaper(slug){
  if(!CHAT_WALLPAPERS.some(x=>x[0]===slug)||!state.profile?.id)return;
  const previous=state.profile.chat_wallpaper||'none';
  state.profile={...state.profile,chat_wallpaper:slug};
  applyChatAppearance({theme:state.profile.chat_theme||'bbs_cyan',wallpaper:slug});
  const {data,error}=await supabase.from('profiles').update({chat_wallpaper:slug,updated_at:new Date().toISOString()}).eq('id',state.profile.id).select().single();
  if(error){
    state.profile={...state.profile,chat_wallpaper:previous};
    applyChatAppearance({theme:state.profile.chat_theme||'bbs_cyan',wallpaper:previous});
    return toast('O papel de parede caiu atrás do modem.');
  }
  state.profile=data;
  applyChatAppearance();
}
async function blockChatPeer(peerId){
  if(!peerId||peerId===state.profile?.id)return;
  const peer=await profileById(peerId);
  if(!confirm(`Bloquear ${peer?.display_name||'este usuário'}? A amizade será encerrada e novas mensagens serão recusadas.`))return;
  const {error}=await supabase.from('blocks').upsert({blocker_id:state.profile.id,blocked_id:peerId},{onConflict:'blocker_id,blocked_id'});
  if(error)return toast('O bloqueio encontrou uma porta bloqueada. Ironicamente.');
  const friendship=await getFriendshipWith(peerId);
  if(friendship)await supabase.from('friendships').delete().eq('id',friendship.id);
  await supabase.from('mutes').delete().eq('muter_id',state.profile.id).eq('muted_id',peerId);
  state.blockedPeers[peerId]=true;
  delete state.mutedPeers[peerId];
  delete state.friendPresence[peerId];
  closeChatWindow(true);
  if(state.tab==='messages')scheduleMessagesRefresh();
  if(isFeedTab()){loadFeed();if(state.tab==='feed')loadStoriesStrip();}
  toast(`${peer?.display_name||'Usuário'} foi bloqueado. Ele também saiu do seu feed.`);
}

function ensureReportUserDialog(){
  let dialog=$('#report-user-dialog');
  if(dialog)return dialog;
  dialog=document.createElement('dialog');
  dialog.id='report-user-dialog';
  dialog.className='report-user-dialog';
  dialog.innerHTML='<form method="dialog" class="report-user-card"><header><span class="section-code">DENUNCIA // PERFIL</span><button value="cancel" aria-label="Fechar">×</button></header><h3 id="report-user-title">Denunciar usuario</h3><p>Informe o motivo e inclua contexto suficiente para revisao.</p><label>motivo<select id="report-user-reason"><option value="assedio">assedio</option><option value="odio">discriminacao</option><option value="spam">spam</option><option value="risco">risco</option><option value="outro">outro</option></select></label><label>detalhes<textarea id="report-user-details" maxlength="500" placeholder="descreva o ocorrido..."></textarea></label><footer><button value="cancel">cancelar</button><button id="report-user-submit" value="default">enviar denuncia</button></footer></form>';
  document.body.appendChild(dialog);
  return dialog;
}
async function reportUser(userId){
  if(!userId||userId===state.profile?.id)return toast('Nao e possivel denunciar o proprio perfil.');
  const peer=await profileById(userId);
  const dialog=ensureReportUserDialog();
  dialog.dataset.userId=userId;
  $('#report-user-title').textContent='Denunciar '+(peer?.display_name||'usuario');
  $('#report-user-details').value='';
  $('#report-user-reason').value='outro';
  $('#report-user-submit').onclick=async e=>{
    e.preventDefault();
    const reason=$('#report-user-reason').value;
    const details=String($('#report-user-details').value||'').trim();
    if(details.length<5)return toast('Inclua mais contexto.');
    const {error}=await supabase.from('reports').insert({reporter_id:state.profile.id,reported_profile_id:userId,reason,details});
    if(error){console.error('report user',error);return rateLimitToast(error,'A denuncia nao foi enviada.');}
    closeCompatDialog(dialog);
    toast('Denuncia enviada para a equipe.');
  };
  openCompatDialog(dialog);
}
async function unblockPeer(peerId){
  if(!peerId||!state.profile?.id)return;
  const button=document.querySelector(`[data-unblock="${CSS.escape(peerId)}"]`);
  if(button){button.disabled=true;button.textContent='desbloqueando...';}
  const {data,error}=await supabase.from('blocks').delete().eq('blocker_id',state.profile.id).eq('blocked_id',peerId).select('blocked_id');
  if(error){
    if(button){button.disabled=false;button.textContent='desbloquear';}
    console.error('unblock failed',error);
    return toast('O desbloqueio tropeçou na maçaneta.');
  }
  if(!data?.length){
    await loadBlockedPeers();
    loadBlockedPanel();
    return toast('Esse bloqueio já não existia. A interface estava atrasada.');
  }
  delete state.blockedPeers[peerId];
  await loadBlockedPanel();
  if(isFeedTab()){loadFeed();if(state.tab==='feed')loadStoriesStrip();}
  toast('Usuário desbloqueado. A amizade não volta sozinha, porque até botão precisa de limites.');
}
async function loadBlockedPanel(){
  const host=$('#blocked-panel');if(!host||!state.profile?.id)return;
  const {data:rows,error}=await supabase.from('blocks').select('blocked_id,created_at').eq('blocker_id',state.profile.id).order('created_at',{ascending:false});
  if(error){host.innerHTML='<p>Não foi possível consultar os bloqueios.</p>';return;}
  const ids=(rows||[]).map(x=>x.blocked_id);
  state.blockedPeers=Object.fromEntries(ids.map(id=>[id,true]));
  if(!ids.length){host.innerHTML='<p>Ninguém bloqueado. A paz pode ser temporária.</p>';return;}
  const {data:profiles}=await supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',ids);
  const map=Object.fromEntries((profiles||[]).map(p=>[p.id,p]));
  host.innerHTML=(rows||[]).map(row=>{const p=map[row.blocked_id]||{};return `<div class="blocked-row"><span class="mini-avatar">${avatarHtml(p.avatar_url,p.display_name||'?')}</span><div><b>${identityNameHtml(row.blocked_id,p.display_name||'usuário')}</b><small>@${escapeHtml(p.handle||'...')}</small></div><button data-unblock="${row.blocked_id}">desbloquear</button></div>`;}).join('');
  $$('[data-unblock]').forEach(b=>b.onclick=()=>unblockPeer(b.dataset.unblock));
}

function avatarAssetUrl(url=''){
  const value=String(url||'');
  if(!value)return '';
  if(value.startsWith('assets/avatars/')){
    const clean=value.split('?')[0];
    return clean+'?v=20261002-native304-1';
  }
  return value;
}
function avatarHtml(url,name='?'){
  const src=avatarAssetUrl(url);
  return src?`<img src="${escapeAttr(src)}" alt="" loading="lazy">`:escapeHtml(initials(name));
}
function renderNavAvatar(){ const el=$('#nav-avatar'); if(el)el.innerHTML=avatarHtml(state.profile?.avatar_url,state.profile?.display_name||'?'); }
function characterSpriteClass(character){ return ''; }
/* Habitantes: artes pixel-art enviadas por Humberto (13 dez 2026) vencem o
   avatar_url do banco em notificações, interações, mensagens e retratos.
   Arte única embutida como variável CSS em praca-viva.css. */
const HABITANTE_ARTE_NOVA={algo:'arte-algo','404':'arte-404',rei_engajamento:'arte-rei',aquele_le_tudo:'arte-aquele',alem:'arte-alem'};
const HABITANTE_ARTE_VAR={npc:'--rosto-npc',algo:'--rosto-algo','404':'--rosto-404',rei_engajamento:'--rosto-rei',aquele_le_tudo:'--rosto-aquele',alem:'--rosto-alem'};
const HABITANTE_CORPO={npc:'corpo-npc',algo:'corpo-algo','404':'corpo-404',rei_engajamento:'corpo-rei',aquele_le_tudo:'corpo-aquele',alem:'corpo-alem'};
const HABITANTE_ROSTO={npc:'rosto-npc',algo:'rosto-algo','404':'rosto-404',rei_engajamento:'rosto-rei',aquele_le_tudo:'rosto-aquele',alem:'rosto-alem'};
function characterArtAvatar(slug){
  const varName=HABITANTE_ARTE_VAR[slug];
  if(!varName)return '';
  const raw=getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  const match=raw.match(/url\(["']?(data:[^"')]+)["']?\)/);
  return match?match[1]:'';
}
function characterVisual(character,extra=''){
  const slug=character?.slug;
  if(extra.includes('character-portrait-sprite')&&HABITANTE_CORPO[slug])return `<span class="character-hq habitante-corpo ${HABITANTE_CORPO[slug]} ${extra}" role="img" aria-label="${escapeAttr(character?.name||'Habitante')}"></span>`;
  if(extra.includes('encounter-character-hq')&&HABITANTE_ROSTO[slug])return `<span class="character-hq habitante-rosto ${HABITANTE_ROSTO[slug]} ${extra}" role="img" aria-label="${escapeAttr(character?.name||'Habitante')}"></span>`;
  if(character?.slug==='npc')return `<span class="character-hq npc-avatar-novo ${extra}" role="img" aria-label="${escapeAttr(character?.name||'NPC')}"></span>`;
  const arte=HABITANTE_ARTE_NOVA[character?.slug];
  if(arte)return `<span class="character-hq habitante-arte-nova ${arte} ${extra}" role="img" aria-label="${escapeAttr(character?.name||'Habitante')}"></span>`;
  const src=characterImage(character);
  return `<img class="character-hq ${extra}" src="${escapeAttr(src)}" alt="${escapeAttr(character?.name||'Habitante')}" loading="lazy">`;
}
let lastTrackAt=0,lastTrackKey='';
async function trackAction(action_type,surface=state.tab,metadata={}){
  if(!state.profile?.id)return;
  const key=action_type+'|'+surface+'|'+(metadata?.control||'');
  const now=Date.now();
  if(key===lastTrackKey&&now-lastTrackAt<4000)return;
  lastTrackKey=key;lastTrackAt=now;
  const clean={};
  Object.entries(metadata||{}).slice(0,8).forEach(([k,v])=>clean[String(k).slice(0,40)]=String(v).slice(0,100));
  supabase.from('user_actions').insert({user_id:state.profile.id,action_type:String(action_type).slice(0,80),surface:String(surface||'app').slice(0,40),metadata:clean}).then(()=>{});
}

function weightedPick(items=[]){
  if(!items.length)return null;
  const total=items.reduce((sum,item)=>sum+Math.max(1,Number(item.weight)||1),0);
  let cursor=Math.random()*total;
  for(const item of items){cursor-=Math.max(1,Number(item.weight)||1);if(cursor<=0)return item;}
  return items[items.length-1];
}
function algoSay(context='feed_default'){
  const el=$('#algo-line');
  if(!el)return;
  const contextual=state.world.dialogues.filter(d=>d.context===context);
  const fallback=state.world.dialogues.filter(d=>d.context==='feed_default');
  const line=weightedPick(contextual.length?contextual:fallback);
  el.textContent=line?.body||'Estou tentando organizar pessoas sem transformá-las em gráfico. É um ambiente de trabalho hostil.';
}
function characterImage(character){ return character?.avatar_url||character?.image_path||''; }
function paintEncounter(payload,preview=false){
  const card=$('#world-encounter');
  if(!card||!payload?.character)return;
  const interaction=payload.interaction||{};
  const c=payload.character;
  const known=state.world.characters[c.slug]||c;
  const image=$('#encounter-image');
  image.className='encounter-image';
  image.innerHTML=characterVisual(known,'encounter-character-hq');
  image.setAttribute('aria-label',c.name||known.name||'Habitante');
  $('#encounter-name').textContent=c.name||known.name||'Habitante';
  $('#encounter-role').textContent=c.role||known.role||'habitante do AVESSO';
  $('#encounter-line').textContent=interaction.body||payload.text||'...';
  $('#encounter-source').textContent=preview?'ARQUIVO DO HABITANTE':(interaction.source==='ai'||payload.ai?'MUNDO // AO VIVO':'MUNDO // ROTEIRO');
}
function encounterKey(payload){
  const c=payload?.character||{};
  const interaction=payload?.interaction||{};
  return `${c.slug||c.id||c.name||'habitante'}|${String(interaction.body||payload?.text||'').trim().slice(0,120)}`;
}
function runEncounterQueue(){
  if(state.world.notificationBusy)return;
  const next=state.world.notificationQueue.shift();
  if(!next)return;
  const now=Date.now();
  if(!next.preview&&(state.socialNotificationBusy||now-state.world.lastNotificationAt<90000)){
    state.world.notificationQueue.length=0;
    return;
  }
  state.world.notificationBusy=true;
  const card=$('#world-encounter');
  paintEncounter(next.payload,next.preview);
  card.classList.remove('hidden','msn-out');
  requestAnimationFrame(()=>requestAnimationFrame(()=>card.classList.add('msn-in')));
  clearTimeout(state.world.encounterTimer);
  state.world.encounterTimer=setTimeout(()=>dismissEncounter(),5000);
}
function dismissEncounter(){
  const card=$('#world-encounter');
  if(!card)return;
  clearTimeout(state.world.encounterTimer);
  card.classList.remove('msn-in');
  card.classList.add('msn-out');
  setTimeout(()=>{
    card.classList.add('hidden');
    card.classList.remove('msn-out');
    state.world.notificationBusy=false;
    state.world.lastNotificationAt=Date.now();
    state.world.notificationQueue.length=0;
  },480);
}
function showEncounter(payload,preview=false){
  if(!payload?.character)return;
  const interaction=payload.interaction||{};
  if(!preview&&interaction.id&&interaction.id===state.world.lastInteractionId)return;
  if(!preview&&interaction.id)state.world.lastInteractionId=interaction.id;
  const key=encounterKey(payload);
  if(!preview&&state.world.recentNotificationKeys.includes(key))return;
  if(!preview&&(state.world.notificationBusy||state.socialNotificationBusy||Date.now()-state.world.lastNotificationAt<90000))return;
  state.world.recentNotificationKeys=[key,...state.world.recentNotificationKeys.filter(x=>x!==key)].slice(0,8);
  state.world.notificationQueue=[{payload,preview}];
  runEncounterQueue();
}
function maybeWorldCharacter(trigger,options={},chance=.16,cooldown=180000){
  const now=Date.now();
  if(!state.session||!state.profile||state.world.notificationBusy||state.socialNotificationBusy)return null;
  if(now-state.world.lastReactiveAt<cooldown||now-state.world.lastNotificationAt<90000)return null;
  if(Math.random()>chance)return null;
  state.world.lastReactiveAt=now;
  return askWorldCharacter(trigger,options);
}
async function askWorldCharacter(trigger,options={}){
  if(!state.session||!state.profile||document.body.classList.contains('avesso-onboarding-open'))return null;
  try{
    const {data,error}=await supabase.functions.invoke('world-character',{body:{
      trigger,
      character:options.character||null,
      post_id:options.post_id||null,
      action_type:options.action_type||null,
      surface:options.surface||state.tab||'app',
      metadata:options.metadata||{}
    }});
    if(error||!data||data.skipped)return null;
    if(!options.silent)showEncounter(data);
    return data;
  }catch(e){
    console.warn('O Mundo do AVESSO ficou quieto:',e);
    return null;
  }
}
async function askAlgoFeedReview(trigger,postId){
  if(!postId||!state.session||!state.profile)return null;
  const payload=await askWorldCharacter(trigger,{
    character:'algo',
    post_id:postId,
    action_type:trigger,
    surface:'feed',
    silent:true
  });
  if(payload?.interaction&&isFeedTab())loadFeed();
  return payload;
}
function deliverAqueleReaction(payload){
  if(!payload?.character||!payload?.interaction?.body)return;
  if(payload.delivery==='message'){
    socialNotify({
      title:'Aquele que Lê Tudo',
      body:payload.interaction.body,
      avatar:characterArtAvatar(payload.character.slug||'aquele_le_tudo'),
      kind:'world',
      sound:false
    });
  }else{
    showEncounter(payload);
  }
}
async function maybeAqueleReaction(trigger,metadata={},options={}){
  if(!state.session||!state.profile)return null;
  if(state.world.preferences?.participation_mode==='observer')return null;
  const chance=Number.isFinite(options.chance)?options.chance:.16;
  const cooldown=Number.isFinite(options.cooldown)?options.cooldown:5*60*1000;
  const stableMeta=Object.entries(metadata||{}).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${String(v).slice(0,100)}`).join('|');
  const key=`${trigger}|${stableMeta}`;
  const storedAt=Number(localStorage.getItem('avesso.aquele.lastAt')||0);
  const storedKey=localStorage.getItem('avesso.aquele.lastKey')||'';
  const lastAt=Math.max(state.world.lastAqueleAt||0,storedAt);
  if(Date.now()-lastAt<cooldown||key===state.world.lastAqueleKey||key===storedKey)return null;
  if(Math.random()>chance)return null;
  state.world.lastAqueleAt=Date.now();
  state.world.lastAqueleKey=key;
  try{
    localStorage.setItem('avesso.aquele.lastAt',String(state.world.lastAqueleAt));
    localStorage.setItem('avesso.aquele.lastKey',key);
  }catch{}
  const payload=await askWorldCharacter(trigger,{
    character:'aquele_le_tudo',
    action_type:trigger,
    surface:state.tab||'app',
    metadata,
    silent:true
  });
  if(!payload)return null;
  if(document.hidden)state.world.pendingAquele=payload;
  else deliverAqueleReaction(payload);
  return payload;
}
function scheduleIdleWorld(){
  clearTimeout(state.world.idleTimer);
  if(!state.session)return;
  const delay=(6+Math.random()*6)*60*1000;
  state.world.idleTimer=setTimeout(async()=>{
    if(state.tab==='tower') { /* O Rei publica na Torre; não invade a tela do usuário. */ }
    else if(state.tab==='plaza') { /* a Praça fala dentro do chat, não por cima dele */ }
    else await askWorldCharacter('idle');
    scheduleIdleWorld();
  },delay);
}
function setWorldModeLabel(){
  const mode=state.world.preferences?.participation_mode||'world';
  const visualOnline=Boolean(state.world.settings?.world_interventions_enabled);
  const labels={
    observer:'OBSERVADOR // interações pessoais desligadas',
    world:'MUNDO // visitas e falas ativas',
    chaos:visualOnline?'CAOS // 404 e interferências visuais liberados':'CAOS // 404 autorizado; sabotagens visuais em preparação'
  };
  const profileStatus=$('#profile-world-status');
  if(profileStatus)profileStatus.textContent=labels[mode]||mode.toUpperCase();
}
async function loadWorldState(){
  if(!state.profile?.id)return;
  const [prefsRes,settingsRes,charsRes]=await Promise.all([
    supabase.from('user_world_preferences').select('*').eq('user_id',state.profile.id).maybeSingle(),
    supabase.from('world_settings').select('*').eq('id','global').maybeSingle(),
    supabase.from('characters').select('id,slug,name,role,bio,accent_color,image_path,avatar_url,home_location,presence_state').eq('is_active',true)
  ]);
  let prefs=prefsRes.data;
  if(!prefs&&!prefsRes.error){
    const created=await supabase.from('user_world_preferences').upsert({user_id:state.profile.id},{onConflict:'user_id'}).select().single();
    prefs=created.data;
  }
  state.world.preferences=prefs||{user_id:state.profile.id,participation_mode:'world',allow_post_interference:false,allow_profile_interference:false,allow_character_visits:true};
  state.world.settings=settingsRes.data||{id:'global',world_events_enabled:true,world_interventions_enabled:false};
  state.world.characters=Object.fromEntries((charsRes.data||[]).map(c=>[c.slug,c]));
  state.world.charactersById=Object.fromEntries((charsRes.data||[]).map(c=>[c.id,c]));
  state.world.dialogues=[];
  const algo=state.world.characters.algo;
  if(algo){
    const {data}=await supabase.from('character_dialogues').select('context,body,weight').eq('character_id',algo.id).eq('enabled',true);
    state.world.dialogues=data||[];
  }
  setWorldModeLabel();
  algoSay('feed_default');
}
function openChaosConfirm(){
  return openCompatDialog($('#chaos-confirm-dialog'));
}
function closeChaosConfirm(){
  closeCompatDialog($('#chaos-confirm-dialog'));
}
async function saveWorldMode(mode){
  if(!['observer','world','chaos'].includes(mode)||!state.profile?.id)return;
  // O CAOS exige escolha explícita, mas o confirm() nativo é dispensado
  // automaticamente por automação (e o navegador pode suprimi-lo depois
  // de repetidos; aí o clique "não faz nada"). A confirmação vive num
  // diálogo do próprio AVESSO, com o mesmo texto de antes.
  if(mode==='chaos'){openChaosConfirm();return;}
  return saveWorldModeConfirmed(mode);
}
async function saveWorldModeConfirmed(mode){
  if(!['observer','world','chaos'].includes(mode)||!state.profile?.id)return;
  const patch={
    participation_mode:mode,
    allow_post_interference:mode==='chaos',
    allow_profile_interference:mode==='chaos',
    allow_character_visits:mode!=='observer'
  };
  document.querySelectorAll('[data-world-mode]').forEach(b=>b.disabled=true);
  let {data,error}=await supabase.from('user_world_preferences')
    .update(patch)
    .eq('user_id',state.profile.id)
    .select()
    .maybeSingle();
  if(!error&&!data){
    const created=await supabase.from('user_world_preferences')
      .upsert({user_id:state.profile.id,...patch},{onConflict:'user_id'})
      .select()
      .single();
    data=created.data; error=created.error;
  }
  if(error||!data){
    document.querySelectorAll('[data-world-mode]').forEach(b=>b.disabled=false);
    console.error('world mode update failed',error);
    return toast('O modo não foi salvo. O sistema tropeçou na própria configuração.');
  }
  state.world.preferences=data;
  renderProfile();
  setWorldModeLabel();
  const messages={
    observer:'OBSERVADOR ativo. O mundo continua, mas não entra no seu Canto.',
    world:'MUNDO ativo. Visitas e falas dos habitantes estão permitidas.',
    chaos:'CAOS ativo. O 404 recebeu autorização pessoal. Isso parece uma ideia melhor no papel.'
  };
  trackAction('mode_changed','profile',{mode});
  askWorldCharacter('mode_changed',{action_type:'mode_changed',surface:'profile',metadata:{mode}});
  toast(messages[mode]);
}

document.querySelectorAll('[data-open-auth]').forEach(b=>b.addEventListener('click',()=>openCompatDialog($('#auth-dialog'))));
$('#encounter-close').onclick=()=>dismissEncounter();
$('#chaos-confirm-dialog [data-chaos-confirm]')?.addEventListener('click',()=>{closeChaosConfirm();saveWorldModeConfirmed('chaos');});
$('#chaos-confirm-dialog [data-chaos-cancel]')?.addEventListener('click',closeChaosConfirm);
$('#chaos-confirm-dialog .chaos-confirm-close')?.addEventListener('click',closeChaosConfirm);
$('.dialog-close').onclick=()=>closeCompatDialog($('#auth-dialog'));
$('.avatar-dialog-close').onclick=()=>closeCompatDialog($('#avatar-dialog'));
$('.wallpaper-dialog-close').onclick=()=>closeCompatDialog($('#wallpaper-dialog'));
$('.story-create-close').onclick=()=>{
  stopStoryCamera();
  clearStoryPreview();
  state.storyCapturedFile=null;
  closeCompatDialog($('#story-create-dialog'));
};
$('.story-view-close').onclick=closeStoryViewer;
const storyViewDialog=$('#story-view-dialog');
storyViewDialog?.addEventListener('click',e=>{
  if(e.target===storyViewDialog)closeStoryViewer();
});
storyViewDialog?.addEventListener('close',()=>{
  clearStoryTimer();
  state.storyCurrentId=null;
});
const storyCreateDialog=$('#story-create-dialog');
storyCreateDialog?.addEventListener('close',()=>{
  stopStoryCamera();
  clearStoryPreview();
  state.storyCapturedFile=null;
});
$('#story-publish').onclick=publishStory;
$('#story-camera-open').onclick=openStoryCamera;
$('#story-camera-switch').onclick=switchStoryCamera;
$('#story-camera-photo').onclick=takeStoryPhoto;
$('#story-camera-record').onclick=toggleStoryRecording;
$('#story-camera-close').onclick=stopStoryCamera;
$('#story-image').onchange=e=>{
  const file=e.target.files?.[0]||null;
  state.storyCapturedFile=null;
  stopStoryCamera();
  if(!file){clearStoryPreview();return;}
  const allowed=/^(image\/(jpeg|png|webp|gif)|video\/(webm|mp4|quicktime))$/i.test(file.type||'');
  if(!allowed){e.target.value='';clearStoryPreview();return toast('Story aceita imagem, GIF, WEBM, MP4 ou MOV.');}
  renderStoryMediaPreview(file);
};
$('[data-auth-mode]').forEach(b=>b.onclick=()=>setAuthMode(b.dataset.authMode));
$('#auth-password-toggle')?.addEventListener('click',e=>{
  const input=$('#auth-password');
  if(!input)return;
  const visible=input.type==='text';
  input.type=visible?'password':'text';
  e.currentTarget.textContent=visible?'mostrar':'ocultar';
  e.currentTarget.setAttribute('aria-pressed',String(!visible));
  e.currentTarget.setAttribute('aria-label',visible?'Mostrar senha':'Ocultar senha');
});
function setAuthMode(mode){
  state.mode=mode;
  const login=mode==='login';
  $('[data-auth-mode]').forEach(b=>{
    const active=b.dataset.authMode===mode;
    b.classList.toggle('active',active);
    b.setAttribute('aria-selected',String(active));
  });
  $('#signup-fields')?.classList.toggle('hidden',login);
  $('#resend-confirmation')?.classList.add('hidden');
  const submit=$('#auth-submit');
  if(submit)submit.textContent=login?'entrar no AVESSO':'criar meu canto';
  const title=$('#auth-title');
  if(title)title.textContent=login?'Entre de novo':'Crie seu Canto';
  const note=$('#auth-mode-note');
  if(note)note.textContent=login
    ?'Seu Canto continua onde você deixou. Use o mesmo e-mail e senha.'
    :'Você escolhe um nome e um @. Avatar, bio e o resto entram logo depois.';
  const context=$('#auth-context');
  if(context)context.innerHTML=login
    ?'<span>voltando ao AVESSO</span><p>Feed, conversas, Meu Canto e suas preferências voltam com sua conta.</p>'
    :'<span>depois do cadastro</span><p>Você escolhe avatar, ajusta sua identidade e recebe uma introdução rápida sobre Feed, Praça, Amigos & Cúmplices e Meu Canto.</p>';
  const password=$('#auth-password');
  if(password)password.autocomplete=login?'current-password':'new-password';
  $('#auth-message').textContent='';
}

$('#auth-form').addEventListener('submit',async(e)=>{e.preventDefault();if(state.mode==='signup'&&state.siteSettings?.login_settings?.registration_enabled===false){$('#auth-message').textContent='Novos cadastros estão temporariamente desativados pelo administrador.';return;}const form=e.currentTarget;const f=new FormData(form);const email=f.get('email');const password=f.get('password');const submit=$('#auth-submit');const submitLabel=submit.textContent;submit.disabled=true;$('#auth-message').textContent='conversando com os computadores...';let result;try{if(state.mode==='signup'){const handle=String(f.get('handle')||'').toLowerCase();const display_name=String(f.get('display_name')||'').trim().slice(0,80);if(!display_name){result={error:{message:'Escolha um nome exibido. Vale símbolo, emoji, drama e decisões questionáveis.'}}}else if(!/^[a-z0-9_]{3,24}$/.test(handle)){result={error:{message:'Seu @ precisa ter 3–24 letras minúsculas, números ou _.'}}}else{result=await supabase.auth.signUp({email,password,options:{data:{handle,display_name},emailRedirectTo:SITE_URL}});}}else result=await supabase.auth.signInWithPassword({email,password});}catch(err){$('#auth-message').textContent='Não consegui falar com o servidor de autenticação. Verifique sua conexão e tente de novo.';return}finally{submit.disabled=false;submit.textContent=submitLabel;submit.removeAttribute('aria-disabled');form.removeAttribute('aria-busy');}if(!result||result.error){$('#auth-message').textContent=result&&result.error?(humanError(result.error.message)||'Não consegui falar com o servidor de autenticação. Verifique sua conexão e tente de novo.'):'Não consegui falar com o servidor de autenticação. Verifique sua conexão e tente de novo.';return}if(state.mode==='signup'&&!result.data?.session){$('#auth-message').textContent='Confira seu e-mail e use o link mais recente. Se já confirmou a conta, abra a aba de entrar e use sua senha.';$('#resend-confirmation').classList.remove('hidden');return}closeCompatDialog($('#auth-dialog'));toast('Você entrou. Tente não estragar tudo.');});

$('#resend-confirmation').onclick=async()=>{const email=new FormData($('#auth-form')).get('email');if(!email)return toast('Digite seu e-mail primeiro. Adivinhação ainda está em beta.');const button=$('#resend-confirmation');button.disabled=true;button.textContent='reenviando...';let error;let threw=false;try{({error}=await supabase.auth.resend({type:'signup',email,options:{emailRedirectTo:SITE_URL}}));}catch(resendError){error=resendError;threw=true;}button.disabled=false;button.textContent='reenviar confirmação de e-mail';if(error){$('#auth-message').textContent=threw?'Não consegui falar com o servidor de autenticação. Verifique sua conexão e tente de novo.':(humanError(error.message)||'Não consegui falar com o servidor de autenticação. Verifique sua conexão e tente de novo.');return}$('#auth-message').textContent='Se a conta ainda estiver pendente, você receberá um novo link. Se já confirmou, entre com sua senha.';toast('Solicitação recebida. Confira seu e-mail ou tente entrar.');};

function humanError(m){const value=String(m||'');const lower=value.toLowerCase();if(lower.includes('email not confirmed'))return'Confirme seu e-mail antes de entrar. Use o link mais recente ou solicite outro na aba de cadastro.';if(lower.includes('invalid login'))return'E-mail ou senha não conferem. Se você já confirmou, use a senha do cadastro.';if(lower.includes('already registered'))return'Este e-mail já tem cadastro. Use a aba de entrar.';if(lower.includes('expired')||lower.includes('otp_expired'))return'Este link expirou ou já foi utilizado. Se já confirmou, entre com sua senha.';if(lower.includes('fetch')||lower.includes('network')||lower.includes('failed to load')||lower.includes('load failed')||lower.includes('not valid json')||lower.includes('unexpected token')||lower.includes('unexpected end of json'))return'Não consegui falar com o servidor de autenticação. Verifique sua conexão e tente de novo.';if(lower.includes('password'))return'A senha precisa atender aos requisitos de segurança.';return value;}
$('#logout').onclick=async()=>{
  await markPresenceOffline();
  await supabase.auth.signOut();
};
async function goToFeedHome(){
  if(!state.profile)return;
  const previousTab=state.tab;
  if(previousTab==='plaza')stopPlazaRealtime();
  if(previousTab==='public_profile')stopCornerMusic();
  autoMinimizeChat();
  state.tab='feed';
  bumpView();
  document.querySelectorAll('[data-app-tab]').forEach(x=>x.classList.toggle('active',x.dataset.appTab==='feed'));
  $('#feed-heading').textContent='Quem precisa ser visto?';
  applyAppTabLayout();
  try{history.replaceState(null,'',location.pathname+location.search+'#para-cuidar');}catch{}
  await loadStoriesStrip();
  await loadFeed();
}
$('#nav-home-link').onclick=e=>{e.preventDefault();e.stopPropagation();goToFeedHome();};
$('#nav-profile-link').onclick=()=>document.querySelector('[data-app-tab="profile"]')?.click();

supabase.auth.onAuthStateChange((_event,session)=>{
  state.session=session;
  // Fora do if(session): no boot sem sessão o INITIAL_SESSION chega
  // com session=null — e é ele que marca o fim da inicialização do
  // cliente. Se a marca ficasse dentro do if, um login feito logo
  // depois do boot seria classificado como "recuperação" e perderia
  // o glitch.
  if(_event==='INITIAL_SESSION')state.sawInitialSession=true;
  if(session){
    // SIGNED_IN = login recém-feito (glitch + construção) — MAS o
    // gotrue-js também emite SIGNED_IN ao recuperar uma sessão válida
    // do storage no boot (_recoverAndRefresh), antes do
    // INITIAL_SESSION. Um SIGNED_IN que chega antes do primeiro
    // INITIAL_SESSION é recuperação de boot, não login novo — mas
    // desde 11/12/2026 a recuperação também roda o efeito completo
    // (glitch + construção) em toda transição, igual ao login novo.
    // INITIAL_SESSION e TOKEN_REFRESHED também são sessão já
    // existente; o efeito só roda quando há transição de vista.
    state.loginFxOrigin=_event==='SIGNED_IN'?(state.sawInitialSession?'fresh':'restored')
      :_event==='INITIAL_SESSION'?'restored'
      :_event==='TOKEN_REFRESHED'?'restored'
      :state.loginFxOrigin||'none';
    enterApp();
  }else leaveApp();
});
async function loadAdminAccess(){
  if(!state.profile?.id){
    state.isAdmin=false;state.adminRole=null;
    return false;
  }
  const {data,error}=await supabase.from('admin_users').select('role').eq('user_id',state.profile.id).maybeSingle();
  state.isAdmin=!error&&Boolean(data?.role);
  state.adminRole=state.isAdmin?data.role:null;
  const nav=$('#admin-nav-button');
  if(nav)nav.classList.toggle('hidden',!state.isAdmin);
  return state.isAdmin;
}
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&typeof navigator.clearAppBadge==='function')navigator.clearAppBadge().catch(()=>{});
  if(!document.hidden&&feedRealtimeDirty)scheduleFeedRefresh(80);
});

// Efeito de login: glitch + construção da tela.
// O login é a porta do mundo, então a transição tem dois tempos:
//   1. glitch (~1,2s): a tela "erra" — a marca AVESSO com split RGB e
//      cortes de scanline cobre a vista de marketing.
//   2. construção (~1,8s): a tela logada se monta em sequência — nav,
//      cabeçalho, stories, compositor, status, lista e os cards do feed
//      que chegarem durante a janela (renderFeed marca esses cards).
// Quando o efeito roda:
//   - login recém-feito (evento SIGNED_IN): glitch + construção.
//   - recarregar já logado (INITIAL_SESSION ou boot com sessão): o
//     efeito completo também — glitch + construção, igual ao login.
//     Toda vez que a página recarrega com sessão, o mundo se abre
//     do mesmo jeito: a porta é a mesma, não importa quantas vezes
//     você atravessa.
//   - enterApp pode ser chamado 2x no boot (getSession + INITIAL_SESSION):
//     o efeito só roda na chamada que faz a transição (vista escondida
//     -> visível); a segunda encontra a vista já visível e não re-anima.
// Acessibilidade e determinismo:
//   - prefers-reduced-motion pula os dois efeitos (as esperas viram 0 e
//     o CSS desliga as animações); o app fica utilizável imediatamente.
//   - o overlay do glitch é aria-hidden e pointer-events:none, some em
//     até 1,2s e nunca rouba foco; a construção só mexe opacity e
//     transform, sem tirar nada do DOM.
//   - o estado observável vive em documentElement.dataset.loginFx
//     ('glitch' | 'build' | 'done') e no rastro dataset.loginFxTrail
//     ('glitch>build>done'), para o teste esperar o fim sem depender de
//     timing de animação. leaveApp cancela tudo (timers, overlay, classe).
const LOGIN_GLITCH_MS=1200;
const LOGIN_BUILD_MS=1800;
const loginFxState={timers:[],running:false,runId:0,shown:false};
function loginFxReducedMotion(){
  try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches;}
  catch{return false;}
}
function loginFxWait(ms){
  if(ms<=0||loginFxReducedMotion())return Promise.resolve();
  return new Promise(resolve=>{
    const entry={id:0,resolve};
    entry.id=setTimeout(()=>{loginFxState.timers=loginFxState.timers.filter(e=>e!==entry);resolve();},ms);
    loginFxState.timers.push(entry);
  });
}
function loginFxNote(phase){
  const root=document.documentElement;
  root.dataset.loginFx=phase;
  const trail=(root.dataset.loginFxTrail||'').split('>').filter(Boolean);
  if(trail[trail.length-1]!==phase)trail.push(phase);
  root.dataset.loginFxTrail=trail.join('>');
}
function loginFxClear(){
  loginFxState.runId++;
  loginFxState.timers.forEach(entry=>{clearTimeout(entry.id);entry.resolve();});
  loginFxState.timers=[];
  loginFxState.running=false;
  document.querySelector('#avesso-login-glitch')?.remove();
  document.querySelector('#app-view')?.classList.remove('avesso-login-build');
  delete document.documentElement.dataset.loginFx;
  delete document.documentElement.dataset.loginFxTrail;
}
function loginFxShowGlitch(){
  // Uma vez por carregamento: ciclo de auth (leaveApp -> enterApp por
  // lock disputado entre abas, refresh de token) nunca recria o splash.
  if(loginFxState.shown||document.querySelector('#avesso-login-glitch'))return;
  loginFxState.shown=true;
  const overlay=document.createElement('div');
  overlay.id='avesso-login-glitch';
  overlay.setAttribute('aria-hidden','true');
  overlay.innerHTML='<div><div class="avesso-login-glitch-word">AVESSO</div><div class="avesso-login-glitch-status">SINTONIZANDO O AVESSO…</div></div>';
  document.body.appendChild(overlay);
  // Toque/clique em qualquer lugar dispensa na hora (overlay é
  // pointer-events:none, então quem ouve é o documento).
  const dismiss=()=>{overlay.remove();document.removeEventListener('pointerdown',dismiss,true);};
  document.addEventListener('pointerdown',dismiss,true);
  // Watchdog por relógio de parede, não um timer único: se o timer de
  // 2,5s for estrangulado, o intervalo confere a idade real e remove.
  const born=Date.now();
  const watchdog=setInterval(()=>{
    if(!overlay.isConnected){clearInterval(watchdog);return;}
    if(Date.now()-born>=2500){clearInterval(watchdog);dismiss();}
  },250);
  setTimeout(()=>overlay.remove(),2500);
}

let enterAppInFlight=null;
function enterApp(){
  // Single-flight: getSession + INITIAL_SESSION + TOKEN_REFRESHED chamam
  // enterApp quase juntos; chamadas concorrentes disputavam perfil/feed
  // e uma podia retornar no meio da outra, deixando feed/nav parados.
  if(enterAppInFlight)return enterAppInFlight;
  enterAppInFlight=enterAppInner().catch(error=>console.error('enterApp',error))
    .finally(()=>{enterAppInFlight=null;});
  return enterAppInFlight;
}
async function enterAppInner(){
  const appView=$('#app-view');
  const isTransition=appView.classList.contains('hidden');
  const fxOrigin=state.loginFxOrigin||'none';
  state.loginFxOrigin=null;
  // O efeito só roda na chamada que faz a transição; se já estiver
  // rodando, a chamada concorrente segue sem efeito.
  const fx=!isTransition||loginFxState.running||loginFxState.shown?'none':(fxOrigin==='fresh'||fxOrigin==='restored')?'full':'none';
  if(fx!=='none')loginFxState.running=true;
  // A busca do perfil começa antes do glitch: o glitch cobre a latência.
  // O .then com rejeição mantém o caminho de erro existente (toast +
  // status) quando a rede falha, em vez de deixar o enterApp rejeitar em
  // silêncio. Tem que ser .then(resultado, erro): o builder do
  // postgrest-js é um thenable SEM .catch — um .catch aqui lançaria
  // TypeError síncrono e o login morreria antes mesmo de trocar a vista
  // (regressão que o CI #446/#448 pegou).
  const profilePromise=Promise.race([
    supabase.from('profiles').select('*').eq('id',state.session.user.id).single().then(result=>result,error=>({data:null,error})),
    new Promise(resolve=>setTimeout(()=>resolve({data:null,error:new Error('profile_timeout')}),10000))
  ]);
  if(fx==='full'&&!loginFxReducedMotion()){
    loginFxNote('glitch');
    loginFxShowGlitch();
    await loginFxWait(LOGIN_GLITCH_MS);
    document.querySelector('#avesso-login-glitch')?.remove();
    // O usuário pode ter saído durante o glitch: não ressuscite o app.
    if(!state.session)return;
  }
  $('#marketing-view').classList.add('hidden');
  $('.site-header').classList.add('hidden');
  $('.site-footer').classList.add('hidden');
  appView.classList.remove('hidden');
  clearBootSessionStyle();
  setConnectionHealth(navigator.onLine?'online':'offline');
  if(fx!=='none'){
    const runId=loginFxState.runId;
    loginFxNote('build');
    appView.classList.add('avesso-login-build');
    loginFxWait(LOGIN_BUILD_MS).then(()=>{
      if(runId!==loginFxState.runId)return;
      appView.classList.remove('avesso-login-build');
      loginFxState.running=false;
      loginFxNote('done');
      window.dispatchEvent(new CustomEvent('avesso:login-fx-done',{detail:{origin:fxOrigin}}));
    });
  }else if(!loginFxState.running){
    loginFxNote('done');
  }

  // CORE FIRST de verdade (13/12/2026, build mobileleve1 ficou em
  // "conectando..." para sempre no aparelho): feed e navegação NÃO
  // esperam o perfil. Com a sessão resolvida, um perfil provisório
  // (só o id, que é o que renderFeed/loadFeed usam) destrava layout,
  // nav inferior e a consulta do feed na hora; o perfil real enriquece
  // depois. Se a consulta do perfil pendurar (lock de auth entre abas,
  // 5xx), o feed já está na tela em vez de tela vazia sem nav.
  if(!state.profile?.id||state.profile.id!==state.session.user.id){
    state.profile={id:state.session.user.id,handle:'...',display_name:'carregando...',avatar_url:null};
  }
  state.tab=state.tab||'feed';
  document.querySelectorAll('[data-app-tab]').forEach(x=>x.classList.toggle('active',x.dataset.appTab===state.tab));
  applyAppWallpaper();
  applyAppTabLayout();
  const coreLoad=()=>Promise.allSettled([
    loadFeed(),
    loadImpact(),
    loadStoriesStrip()
  ]);
  // Feed imediato; stories/impacto esperam o perfil real (usam avatar/id
  // em consultas próprias) e entram logo abaixo, sem bloquear posts.
  loadFeed();

  const profileResult=await profilePromise;
  const data=profileResult.data;
  if(profileResult.error||!data){
    // Feed/nav já de pé: não apaga posts nem volta para tela vazia.
    if(!$('#feed-list')?.children?.length){
      const status=$('#feed-status');
      if(status){
        status.classList.remove('hidden');
        status.innerHTML='Não consegui carregar seu perfil. <button type="button" data-profile-retry>tentar de novo</button>';
        status.querySelector('[data-profile-retry]')?.addEventListener('click',()=>location.reload());
      }
    }
    toast('Seu perfil não carregou. O feed continua de pé em vez de fingir que está tudo bem.');
    coreLoad();
  }else{
    state.profile=data;
    if(onboardingNeeded())document.body.classList.add('avesso-onboarding-open');
    $('#nav-name').innerHTML=identityNameHtml(data.id,data.display_name,'nav-identity-name');
    $('#nav-handle').textContent='@'+data.handle;
    renderNavAvatar();
    applyAppWallpaper();
    applyAppTabLayout();
    // Posts já renderizados com perfil provisório ganham avatar/nome
    // reais sem nova consulta; stories/impacto entram agora.
    if(state.feedLoadedPosts?.length)renderFeed(state.feedLoadedPosts,feedThreadSnapshot);
    else loadFeed();
    loadImpact();
    loadStoriesStrip();
  }
  setTimeout(()=>{if(!onboardingNeeded())handleAvessoDeepLink().catch(error=>console.error('deep link',error));},260);

  // Se algum subsistema externo travar, o feed continua funcionando.
  // Mobile leve (13/12/2026): o boot secundário (admin, mundo, realtime,
  // presença, notificações, Torre) espera o feed renderizar no celular
  // em vez de disputar a thread com ele. Teto de 3,5s: nada fica sem
  // ligar, só entra depois do essencial.
  const secondaryBoot=async()=>{
    try{await loadAdminAccess();}catch(error){console.error('admin access boot',error);}
    try{await loadOwnModeration();}catch(error){console.error('moderation boot',error);}
    try{setupOnlineFriendsDock();}catch(error){console.error('friends dock boot',error);}
    try{markPresenceActivity({force:true});}catch(error){console.error('presence activity boot',error);}
    try{startPresenceHeartbeat();}catch(error){console.error('presence heartbeat boot',error);}
    try{syncPresenceCompanionConfig();}catch(error){console.error('presence companion boot',error);}
    try{await loadWorldState();}catch(error){console.error('world boot',error);}
    try{maybeOpenOnboarding();}catch(error){console.error('onboarding boot',error);}
    try{await loadBlockedPeers();}catch(error){console.error('blocks boot',error);}
    try{subscribeRealtime();}catch(error){console.error('realtime boot',error);}
    try{startDirectRealtime();}catch(error){console.error('direct realtime boot',error);}
    try{await primeFriendPresenceCache();}catch(error){console.error('friend cache boot',error);}
    try{startFriendPresenceWatch();}catch(error){console.error('friend watch boot',error);}
    try{await loadMutedPeers();}catch(error){console.error('mutes boot',error);}
    try{registerNotificationWorker();}catch(error){console.error('notification worker boot',error);}
    try{if('Notification' in window&&Notification.permission==='granted')ensureWebPushSubscription();}catch(error){console.error('web push boot',error);}
    // Permissão de notificações agora só é pedida por ação explícita:
    // no onboarding ou em Amigos & Cúmplices.
    try{startStoryRealtime();}catch(error){console.error('story realtime boot',error);}
    try{loadStoryNotifications();}catch(error){console.error('story notifications boot',error);}
    try{scheduleIdleWorld();}catch(error){console.error('idle world boot',error);}
    try{scheduleTowerPulse();}catch(error){console.error('tower boot',error);}
    try{trackAction('login','app');}catch(error){console.error('track login',error);}
    setTimeout(()=>{try{notifyPendingFriendRequests();}catch{}},900);
    setTimeout(()=>{try{loadStaffNotifications();}catch{}},1100);
    setTimeout(()=>{try{askWorldCharacter('login',{action_type:'login',surface:'app'});}catch{}},1400);
  };
  if(window.matchMedia&&window.matchMedia('(max-width:820px)').matches){
    const startedAt=Date.now();
    const waitFeed=()=>{
      if($('#feed-list')?.children?.length||Date.now()-startedAt>=3500){
        if(window.requestIdleCallback)requestIdleCallback(()=>secondaryBoot(),{timeout:1500});
        else setTimeout(secondaryBoot,300);
      }else setTimeout(waitFeed,250);
    };
    waitFeed();
  }else secondaryBoot();

  // Watchdog: nunca deixar a tela presa eternamente em "conectando".
  setTimeout(()=>{
    if(!state.profile||state.tab!=='feed')return;
    const status=$('#feed-status');
    const list=$('#feed-list');
    const stuck=status&&!status.classList.contains('hidden')&&/conectando|carregando/i.test(status.textContent||'');
    if(stuck||!list?.children?.length){
      coreLoad().then(()=>{
        const stillEmpty=!$('#feed-list')?.children?.length;
        if(stillEmpty&&status){
          status.classList.remove('hidden');
          status.textContent='Nada carregou ainda. Use ↻ para tentar novamente.';
        }
      });
    }
  },4500);
}
// Remove o estilo anti-flash injetado pelo index.html quando há sessão
// salva. A partir daqui as classes .hidden mandam na visibilidade.
function clearBootSessionStyle(){document.querySelector('#avesso-boot-session')?.remove();}
function leaveApp(){
  clearBootSessionStyle();
  closeCompatDialog($('#avesso-onboarding-dialog'));
  loginFxClear();
  document.body.classList.remove('avesso-onboarding-open');
  clearTimeout(state.world.idleTimer);
  clearTimeout(state.world.towerTimer);
  clearTimeout(state.nowPlayingPushTimer);
  clearInterval(state.presenceTimer);
  clearInterval(state.presenceWatchTimer);
  state.friendPresence={};
  state.friendPresenceReady=false;
  state.mutedPeers={};
  state.blockedPeers={};
  state.pendingAttentionPeerId=null;
  stopPlazaRealtime();
  stopDirectRealtime();
  stopStaffInternalRealtime();
  stopStoryRealtime();
  stopCornerMusic();
  closeStoryViewer();
  closeChatWindow(true);
  document.body.classList.remove('avesso-app-active');
  $('#online-friends-dock')?.classList.add('hidden');
  state.profile=null;
  state.isAdmin=false;state.adminRole=null;state.adminSnapshot=null;state.suspended=false;state.suspension=null;
  document.body.classList.remove('account-suspended');
  $('#admin-nav-button')?.classList.add('hidden');
  $('#app-view').classList.add('hidden');
  $('#marketing-view').classList.remove('hidden');
  $('.site-header').classList.remove('hidden');
  $('.site-footer').classList.remove('hidden');
}

let searchTimer;$('#recipient-search').addEventListener('input',e=>{state.recipient=null;clearTimeout(searchTimer);const q=e.target.value.trim();if(q.length<2){$('#recipient-results').classList.add('hidden');return}searchTimer=setTimeout(()=>searchProfiles(q),250)});
async function searchProfiles(q){const term=escapePostgrestOrLike(String(q||'').slice(0,80));const {data,error}=await supabase.from('profiles').select('id,handle,display_name').or(`handle.ilike."%${term}%",display_name.ilike."%${term}%"`).neq('id',state.profile.id).limit(12);if(error)return toast('A busca tropeçou. Tente de novo.');const visible=(data||[]).filter(p=>!isPeerBlocked(p.id)).slice(0,6);const box=$('#recipient-results');box.innerHTML=visible.map(p=>`<button data-user='${p.id}' data-name='${escapeAttr(p.display_name)}' data-handle='${escapeAttr(p.handle)}'><span>${identityNameHtml(p.id,p.display_name)}</span><small>@${escapeHtml(p.handle)}</small></button>`).join('')||'<button disabled>ninguém encontrado neste pedaço da internet</button>';box.classList.remove('hidden');box.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>{state.recipient={id:b.dataset.user,name:b.dataset.name,handle:b.dataset.handle};$('#recipient-search').value=`${b.dataset.name} (@${b.dataset.handle})`;box.classList.add('hidden')});}

function updateComposerTarget(){
  const directed=$('#post-target').value==='person';
  $('#recipient-row').classList.toggle('hidden',!directed);
  $('#post-visibility').disabled=!directed;
  if(!directed){
    state.recipient=null;
    $('#recipient-search').value='';
    $('#recipient-results').classList.add('hidden');
    $('#post-visibility').value='publico';
  }
  $('#composer-hint').textContent=directed?'Escolha a pessoa pelo @. Você decide se a mensagem será pública ou privada.':'Publicação aberta à comunidade. Não é necessário marcar ninguém.';
  $('#post-body').placeholder=directed?'Reconheça, pergunte ou ofereça ajuda a essa pessoa.':'Pergunte, reconheça ou compartilhe algo que ajude a comunidade.';
}
$('#post-target').addEventListener('change',updateComposerTarget);
updateComposerTarget();
setupFeedEmoticons();
$('#post-body').addEventListener('input',e=>$('#char-count').textContent=420-e.target.value.length);
$('#post-image').addEventListener('change',e=>{
  const file=e.target.files?.[0]||null;
  if(!file){state.postImageFile=null;$('#image-preview').classList.add('hidden');return;}
  if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type))return toast('Formato não suportado. A internet inventou muitos; não precisamos de todos.');
  if(file.size>5*1024*1024){e.target.value='';return toast('Imagem acima de 5 MB. Pixels também precisam de limites.');}
  state.postImageFile=file;
  const url=URL.createObjectURL(file);
  $('#image-preview-img').src=url;
  $('#image-preview-name').textContent=file.name;
  $('#image-preview').classList.remove('hidden');
  trackAction('image_selected','composer',{type:file.type,size:file.size});
});
$('#remove-image').onclick=()=>{
  state.postImageFile=null;
  state.postGifUrl='';
  $('#post-image').value='';
  if($('#post-gif-file'))$('#post-gif-file').value='';
  if($('#post-gif-url'))$('#post-gif-url').value='';
  $('#image-preview').classList.add('hidden');
};
function repoGifByRef(value=''){
  const match=String(value||'').match(/^avesso-gif:([a-z0-9_-]+)$/i);
  return match?AVESSO_GIFS.find(g=>g.id===match[1])||null:null;
}
function postImageSrc(value=''){
  return repoGifByRef(value)?.src||String(value||'');
}
function isGifPostImage(value=''){
  const raw=String(value||'');
  return Boolean(repoGifByRef(raw)||/^data:image\/gif/i.test(raw)||/\.gif(?:$|[?#])/i.test(raw)||/media\.giphy\.com|i\.giphy\.com|media\.tenor\.com|c\.tenor\.com/i.test(raw));
}
function directGifUrl(raw){
  const value=String(raw||'').trim();
  if(!value)return'';
  try{
    const url=new URL(value);
    if(!['http:','https:'].includes(url.protocol))return'';
    const host=url.hostname.toLowerCase();
    const gifPath=/\.gif(?:$|[?#])/i.test(url.href);
    const knownHost=['media.giphy.com','i.giphy.com','media.tenor.com','c.tenor.com'].some(x=>host===x||host.endsWith('.'+x));
    return gifPath||knownHost?url.href:'';
  }catch{return'';}
}
function renderRepoGifLibrary(){
  const host=$('#post-gif-library');
  if(!host||host.dataset.ready)return;
  host.dataset.ready='1';
  host.innerHTML=AVESSO_GIFS.map(g=>`<button type="button" class="repo-gif-choice" data-repo-gif="${escapeAttr(g.id)}" title="${escapeAttr(g.label)}"><img src="${g.src}" alt=""><span>${escapeHtml(g.label)}</span></button>`).join('');
  host.querySelectorAll('[data-repo-gif]').forEach(button=>button.onclick=()=>{
    const gif=AVESSO_GIFS.find(item=>item.id===button.dataset.repoGif);
    if(!gif)return;
    state.postGifUrl=`avesso-gif:${gif.id}`;
    state.postImageFile=null;
    $('#post-gif-file').value='';
    $('#post-gif-url').value='';
    $('#image-preview-img').src=gif.src;
    $('#image-preview-name').textContent=`GIF AVESSO // ${gif.label}`;
    $('#image-preview').classList.remove('hidden');
    $('#post-gif-status').textContent=`${gif.label} selecionado do repositório.`;
    host.querySelectorAll('.repo-gif-choice').forEach(x=>x.classList.toggle('active',x===button));
  });
}
$('#post-gif-toggle').onclick=()=>{
  const row=$('#post-gif-row');
  const open=row.classList.toggle('hidden')===false;
  $('#post-gif-toggle').classList.toggle('active',open);
  if(open){
    renderRepoGifLibrary();
    setTimeout(()=>$('#post-gif-url')?.focus(),40);
  }
};
$('#post-gif-file').onchange=e=>{
  const file=e.target.files?.[0]||null;
  if(!file)return;
  if(file.type!=='image/gif'){e.target.value='';return toast('Esse arquivo não é GIF. O nome do botão tentou avisar.');}
  if(file.size>8*1024*1024){e.target.value='';return toast('GIF acima de 8 MB. Até nostalgia precisa de limite.');}
  state.postImageFile=file;
  state.postGifUrl='';
  $('#post-image').value='';
  $('#post-gif-url').value='';
  const url=URL.createObjectURL(file);
  $('#image-preview-img').src=url;
  $('#image-preview-name').textContent=file.name;
  $('#image-preview').classList.remove('hidden');
  $('#post-gif-status').textContent='GIF local pronto para o feed.';
  $('#post-gif-library')?.querySelectorAll('.repo-gif-choice').forEach(x=>x.classList.remove('active'));
};
$('#post-gif-url').oninput=e=>{
  const url=directGifUrl(e.target.value);
  state.postGifUrl=url;
  const status=$('#post-gif-status');
  if(!e.target.value.trim()){status.textContent='arquivo ou link direto. GIF não precisa virar startup.';return;}
  if(!url){status.textContent='link não parece apontar para um GIF direto.';return;}
  state.postImageFile=null;
  $('#post-gif-file').value='';
  $('#post-image').value='';
  $('#image-preview-img').src=url;
  $('#image-preview-name').textContent='GIF por link';
  $('#image-preview').classList.remove('hidden');
  status.textContent='GIF reconhecido · pronto para se mexer inutilmente.';
  $('#post-gif-library')?.querySelectorAll('.repo-gif-choice').forEach(x=>x.classList.remove('active'));
};
$('#post-gif-clear').onclick=()=>{
  state.postGifUrl='';
  state.postImageFile=null;
  $('#post-gif-file').value='';
  $('#post-gif-url').value='';
  $('#post-gif-row').classList.add('hidden');
  $('#post-gif-toggle').classList.remove('active');
  $('#image-preview').classList.add('hidden');
  $('#post-gif-status').textContent='escolha um GIF do AVESSO, envie arquivo ou cole link direto.';
  $('#post-gif-library')?.querySelectorAll('.repo-gif-choice').forEach(x=>x.classList.remove('active'));
};
$('#post-media-link-toggle').onclick=()=>{
  const row=$('#post-media-link-row');
  const open=row.classList.toggle('hidden')===false;
  $('#post-media-link-toggle').classList.toggle('active',open);
  if(open)setTimeout(()=>$('#post-media-link')?.focus(),40);
};
$('#post-media-link-clear').onclick=()=>{
  $('#post-media-link').value='';
  $('#post-media-link-row').classList.add('hidden');
  $('#post-media-link-toggle').classList.remove('active');
  $('#post-media-link-status').textContent='link reconhecido vira player, não caça-clique';
};
function parseExternalMediaLink(raw){
  const value=String(raw||'').trim();
  if(!value)return null;
  let url;
  try{url=new URL(value);}catch{return null;}
  if(url.protocol!=='https:'&&url.protocol!=='http:')return null;
  const host=url.hostname.toLowerCase().replace(/^www\./,'');
  if(['youtube.com','m.youtube.com','music.youtube.com','youtu.be','youtube-nocookie.com'].includes(host)){
    let id='';
    if(host==='youtu.be')id=url.pathname.split('/').filter(Boolean)[0]||'';
    else if(url.pathname==='/watch')id=url.searchParams.get('v')||'';
    else{
      const parts=url.pathname.split('/').filter(Boolean);
      if(['shorts','embed','live'].includes(parts[0]))id=parts[1]||'';
    }
    if(!/^[A-Za-z0-9_-]{6,20}$/.test(id))return null;
    return {kind:'youtube',provider:'YouTube',url:`https://www.youtube-nocookie.com/embed/${id}`,canonical:`https://www.youtube.com/watch?v=${id}`};
  }
  if(host==='open.spotify.com'){
    const parts=url.pathname.split('/').filter(Boolean);
    let offset=parts[0]==='embed'?1:0;
    if(parts[offset]?.startsWith('intl-'))offset++;
    const type=parts[offset],id=parts[offset+1];
    if(!['track','album','playlist','episode','show','artist'].includes(type)||!/^[A-Za-z0-9]+$/.test(id||''))return null;
    return {kind:'spotify',provider:'Spotify',url:`https://open.spotify.com/embed/${type}/${id}`,canonical:`https://open.spotify.com/${type}/${id}`,spotifyType:type};
  }
  return null;
}
function externalMediaShareUrl(raw){
  const parsed=parseExternalMediaLink(raw);
  return parsed?.canonical||String(raw||'');
}
async function resolveMediaMetadata(raw){
  const parsed=parseExternalMediaLink(raw);
  if(!parsed)return null;
  try{
    const {data,error}=await supabase.functions.invoke('media-metadata',{body:{url:parsed.canonical||raw}});
    if(error)return{title:null,provider:parsed.provider||'',canonical:parsed.canonical||raw};
    return{
      title:String(data?.title||'').trim().slice(0,220)||null,
      author:String(data?.author||'').trim().slice(0,120)||null,
      provider:String(data?.provider||parsed.provider||'').trim().slice(0,40)||null,
      canonical:parsed.canonical||raw
    };
  }catch{
    return{title:null,provider:parsed.provider||'',canonical:parsed.canonical||raw};
  }
}
function cornerMusicLabel(profile){
  if(!profile?.corner_music_url)return'';
  return String(profile.corner_music_title||profile.corner_music_provider||parseExternalMediaLink(profile.corner_music_url)?.provider||'trilha do Canto');
}
function cornerMusicBadgeHtml(profile,{owner=false}={}){
  if(!profile?.corner_music_url)return'';
  const enabled=Boolean(profile.corner_music_enabled);
  if(!owner&&!enabled)return'';
  const label=cornerMusicLabel(profile);
  return `<div class="corner-music-badge ${enabled?'active':'off'}"><span class="now-playing-eq" aria-hidden="true"><i></i><i></i><i></i></span><span><b>♫ ${owner?'sua trilha':'deixou ouvindo'}</b><small>${escapeHtml(label)}</small></span>${owner?'':`<button id="public-corner-music-toggle" type="button">${state.cornerMusicLocallyPaused?'ouvir novamente':'parar de ouvir'}</button>`}</div>`;
}
function refreshPublicCornerMusicControl(profile=state.publicCornerMusicProfile){
  const host=$('#public-corner-music');
  if(!host||!profile)return;
  host.innerHTML=cornerMusicBadgeHtml(profile);
  const toggle=$('#public-corner-music-toggle');
  if(toggle)toggle.onclick=()=>state.cornerMusicLocallyPaused?resumeCornerMusicForVisitor():pauseCornerMusicForVisitor();
}
function pauseCornerMusicForVisitor(){
  if(!state.publicCornerMusicProfile)return;
  clearCornerMusicHost();
  if(state.cornerMusicGestureHandler){
    document.removeEventListener('pointerdown',state.cornerMusicGestureHandler,true);
    document.removeEventListener('keydown',state.cornerMusicGestureHandler,true);
  }
  state.cornerMusicGestureHandler=null;
  state.cornerMusicLocallyPaused=true;
  refreshPublicCornerMusicControl();
}
function resumeCornerMusicForVisitor(){
  const profile=state.publicCornerMusicProfile;
  if(!profile?.corner_music_enabled||!profile.corner_music_url)return;
  state.cornerMusicLocallyPaused=false;
  mountCornerMusic(profile);
  refreshPublicCornerMusicControl(profile);
}
function cornerMusicEmbed(raw){
  const parsed=parseExternalMediaLink(raw);
  if(!parsed)return null;
  if(parsed.kind==='youtube'){
    const match=parsed.url.match(/\/embed\/([A-Za-z0-9_-]+)/);
    const id=match?.[1]||'';
    if(!id)return null;
    const params=new URLSearchParams({
      autoplay:'1',
      controls:'0',
      loop:'1',
      playlist:id,
      playsinline:'1',
      rel:'0',
      modestbranding:'1'
    });
    return {kind:'youtube',src:`${parsed.url}?${params.toString()}`};
  }
  if(parsed.kind==='spotify'){
    const join=parsed.url.includes('?')?'&':'?';
    return {kind:'spotify',src:`${parsed.url}${join}autoplay=1&theme=0`};
  }
  return null;
}
function clearCornerMusicHost(){
  document.getElementById('corner-music-host')?.remove();
}
function stopCornerMusic({forgetProfile=true}={}){
  clearCornerMusicHost();
  if(state.cornerMusicGestureHandler){
    document.removeEventListener('pointerdown',state.cornerMusicGestureHandler,true);
    document.removeEventListener('keydown',state.cornerMusicGestureHandler,true);
  }
  state.cornerMusicGestureHandler=null;
  state.cornerMusicProfileId=null;
  state.cornerMusicLocallyPaused=false;
  if(forgetProfile)state.publicCornerMusicProfile=null;
}
function mountCornerMusic(profile){
  if(!profile?.corner_music_enabled||!profile.corner_music_url)return false;
  if(state.tab!=='public_profile'||state.publicProfileId!==profile.id)return false;
  const media=cornerMusicEmbed(profile.corner_music_url);
  if(!media)return false;
  clearCornerMusicHost();
  const host=document.createElement('div');
  host.id='corner-music-host';
  host.className='corner-music-host';
  host.setAttribute('aria-hidden','true');
  const iframe=document.createElement('iframe');
  iframe.src=media.src;
  iframe.title='';
  iframe.tabIndex=-1;
  iframe.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
  iframe.referrerPolicy='strict-origin-when-cross-origin';
  host.appendChild(iframe);
  document.body.appendChild(host);
  return true;
}
function startCornerMusic(profile){
  stopCornerMusic();
  state.publicCornerMusicProfile=profile||null;
  state.cornerMusicLocallyPaused=false;
  refreshPublicCornerMusicControl(profile);
  if(!profile?.corner_music_enabled||!profile.corner_music_url)return;
  if(!cornerMusicEmbed(profile.corner_music_url))return;
  state.cornerMusicProfileId=profile.id;
  mountCornerMusic(profile);

  // Navegadores modernos podem bloquear áudio automático sem uma interação humana.
  // Se isso acontecer, a primeira interação do visitante tenta iniciar novamente,
  // mantendo o player completamente invisível.
  const retry=()=>{
    if(state.tab!=='public_profile'||state.publicProfileId!==profile.id){
      stopCornerMusic();return;
    }
    mountCornerMusic(profile);
    document.removeEventListener('pointerdown',retry,true);
    document.removeEventListener('keydown',retry,true);
    if(state.cornerMusicGestureHandler===retry)state.cornerMusicGestureHandler=null;
  };
  state.cornerMusicGestureHandler=retry;
  document.addEventListener('pointerdown',retry,{capture:true,once:true});
  document.addEventListener('keydown',retry,{capture:true,once:true});
}
async function saveCornerMusicSettings(){
  const input=$('#corner-music-url');
  const enabled=Boolean($('#corner-music-enabled')?.checked);
  const raw=String(input?.value||'').trim();
  const parsed=raw?parseExternalMediaLink(raw):null;
  if(raw&&!parsed)return toast('Use um link válido do YouTube ou Spotify.');
  if(enabled&&!parsed)return toast('Escolha uma música antes de ligar a trilha automática.');
  const corner_music_url=parsed?.canonical||null;
  const metadata=corner_music_url?await resolveMediaMetadata(corner_music_url):null;
  const corner_music_title=metadata?.title||null;
  const corner_music_provider=metadata?.provider||parsed?.provider||null;
  const {data,error}=await supabase.from('profiles')
    .update({corner_music_url,corner_music_enabled:enabled,corner_music_title,corner_music_provider,updated_at:new Date().toISOString()})
    .eq('id',state.profile.id)
    .select()
    .single();
  if(error)return toast('A trilha tropeçou nos próprios cabos.');
  state.profile=data;
  if(input)input.value=corner_music_url||'';
  const status=$('#corner-music-status');
  if(status)status.textContent=enabled&&corner_music_url?'ATIVA // visitantes recebem a trilha ao entrar':'DESLIGADA // o silêncio venceu esta rodada';
  const hero=$('#profile-hero-corner-music');if(hero)hero.innerHTML=cornerMusicBadgeHtml(state.profile,{owner:true});
  toast(enabled?'Trilha do Canto ativada. O player continuará invisível.':'Trilha automática desligada. O link foi preservado.');
}
async function clearCornerMusicSettings(){
  const {data,error}=await supabase.from('profiles')
    .update({corner_music_url:null,corner_music_enabled:false,corner_music_title:null,corner_music_provider:null,updated_at:new Date().toISOString()})
    .eq('id',state.profile.id)
    .select()
    .single();
  if(error)return toast('A música se recusou a sair da fita.');
  state.profile=data;
  if($('#corner-music-url'))$('#corner-music-url').value='';
  if($('#corner-music-enabled'))$('#corner-music-enabled').checked=false;
  if($('#corner-music-status'))$('#corner-music-status').textContent='SEM FITA // escolha um link quando quiser';
  const hero=$('#profile-hero-corner-music');if(hero)hero.innerHTML='';
  toast('Trilha removida do seu Canto.');
}

function mediaKindFromFile(file){
  if(!file?.type)return null;
  if(file.type.startsWith('audio/'))return'audio';
  if(file.type.startsWith('video/'))return'video';
  return null;
}
function mediaSizeLimit(kind){return kind==='video'?50*1024*1024:20*1024*1024;}
function mediaSizeLabel(kind){return kind==='video'?'50 MB':'20 MB';}
function publicMediaUrl(path){return supabase.storage.from('avesso-media').getPublicUrl(path).data.publicUrl;}
function feedMediaHtml(url,kind,{compact=false}={}){
  if(!url||!['audio','video','youtube','spotify'].includes(kind))return'';
  const cls=`post-media ${compact?'compact':''}`;
  if(kind==='audio')return `<figure class="${cls} post-audio"><div class="post-media-label">♫ ÁUDIO // dê play por sua conta</div><audio controls preload="metadata" src="${escapeAttr(url)}"></audio></figure>`;
  if(kind==='video')return `<figure class="${cls} post-video"><div class="post-media-label">▶ VÍDEO // movimento detectado</div><video controls playsinline preload="metadata" src="${escapeAttr(url)}"></video></figure>`;
  const external=parseExternalMediaLink(url);
  if(!external||external.kind!==kind)return'';
  // Fachada: iframe do YouTube/Spotify só nasce no toque. Vários
  // embeds no feed carregavam players inteiros durante o boot e
  // disputavam a thread principal do celular com o render.
  if(kind==='youtube')return `<figure class="${cls} post-embed post-youtube"><div class="post-media-label">▶ YOUTUBE // janela para outro pedaço da internet</div><div class="embed-frame"><button type="button" class="embed-facade" data-embed-load="${escapeAttr(external.url)}" data-embed-kind="youtube" aria-label="Carregar vídeo do YouTube">▶ tocar vídeo</button></div></figure>`;
  return `<figure class="${cls} post-embed post-spotify"><div class="post-media-label">♫ SPOTIFY // aperte play conscientemente</div><button type="button" class="embed-facade" data-embed-load="${escapeAttr(external.url)}" data-embed-kind="spotify" aria-label="Carregar player do Spotify">♫ carregar player</button></figure>`;
}
async function uploadPostMedia(){
  const file=state.postMediaFile;if(!file)return{url:null,kind:null};
  const kind=mediaKindFromFile(file);
  if(!kind)throw new Error('unsupported media');
  if(file.size>mediaSizeLimit(kind))throw new Error('media too large');
  const ext=(file.name.split('.').pop()|| (kind==='video'?'mp4':'mp3')).replace(/[^a-z0-9]/gi,'').toLowerCase();
  const path=`${state.profile.id}/feed/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const {error}=await supabase.storage.from('avesso-media').upload(path,file,{cacheControl:'31536000',upsert:false,contentType:file.type});
  if(error)throw error;
  return{url:publicMediaUrl(path),kind};
}

async function uploadPostImage(){
  if(!state.postImageFile)return null;
  const optimized=state.postImageFile.type==='image/gif'?state.postImageFile:await compressImageFile(state.postImageFile,{maxEdge:1600,quality:.82});
  const ext=(optimized.name.split('.').pop()||'webp').replace(/[^a-z0-9]/gi,'').toLowerCase();
  const path=`${state.profile.id}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const {error}=await supabase.storage.from('post-images').upload(path,optimized,{cacheControl:'31536000',upsert:false,contentType:optimized.type});
  if(error)throw error;
  return supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl;
}
$('#post-media-link').addEventListener('input',e=>{
  const parsed=parseExternalMediaLink(e.target.value);
  const status=$('#post-media-link-status');
  if(!e.target.value.trim()){if(status)status.textContent='link reconhecido vira player, não caça-clique';return;}
  if(parsed){
    if(status)status.textContent=`${parsed.provider} reconhecido · pronto para incorporar`;
  }else if(status)status.textContent='use um link válido do YouTube ou Spotify';
});
$('#publish-post').onclick=async()=>{
  const body=$('#post-body').value.trim();
  const directed=$('#post-target').value==='person';
  const external=parseExternalMediaLink($('#post-media-link')?.value||'');
  if($('#post-media-link')?.value.trim()&&!external)return toast('Esse link não é um YouTube ou Spotify reconhecível.');
  if(directed&&!state.recipient)return toast('Escolha alguém na busca para direcionar sua mensagem.');
  if(directed&&$('#post-visibility').value==='privado'&&(state.postImageFile||state.postGifUrl||external))return toast('Imagem e mídia incorporada privadas ainda não entram aqui. Bucket público e intimidade são uma dupla ruim.');
  const minText=directed?2:12;
  if(body.length<minText&&!state.postImageFile&&!state.postGifUrl&&!external)return toast(directed?'Para alguém, 2 caracteres bastam. Milagre burocrático.':'No feed aberto, use pelo menos 12 caracteres ou anexe mídia.');
  $('#publish-post').disabled=true;
  let image_url=state.postGifUrl||null,media_url=external?.url||null,media_kind=external?.kind||null;
  try{
    if(!image_url)image_url=await uploadPostImage();
  }catch(e){
    $('#publish-post').disabled=false;
    console.error('media upload failed',e);
    return toast('A mídia tropeçou no upload. A internet fingiu que era 1998 de novo.');
  }
  const gifSelected=Boolean(state.postGifUrl||state.postImageFile?.type==='image/gif');
  const {data:createdPost,error}=await supabase.from('posts').insert({
    author_id:state.profile.id,
    recipient_id:directed?state.recipient.id:null,
    body:body||(media_kind==='youtube'?'Vídeo do YouTube publicado no AVESSO.':media_kind==='spotify'?'Spotify publicado no AVESSO.':media_kind==='video'?'Vídeo publicado no AVESSO.':media_kind==='audio'?'Áudio publicado no AVESSO.':gifSelected?'GIF publicado no AVESSO.':'Imagem publicada no AVESSO.'),
    image_url,
    media_url,
    media_kind,
    visibility:directed?$('#post-visibility').value:'publico'
  }).select('id').single();
  $('#publish-post').disabled=false;
  if(error){console.error('post insert failed',error);return toast(error.code==='P0001'?'Você está publicando rápido demais. Espere alguns minutos.':error.code==='23514'?'A publicação não passou pelas regras de tamanho/visibilidade.':'Não foi possível publicar. Tente novamente.');}
  $('#post-body').value='';$('#recipient-search').value='';$('#char-count').textContent='420';state.recipient=null;
  state.postImageFile=null;state.postGifUrl='';$('#post-image').value='';$('#image-preview').classList.add('hidden');
  if($('#post-gif-file'))$('#post-gif-file').value='';
  if($('#post-gif-url'))$('#post-gif-url').value='';
  if($('#post-gif-row'))$('#post-gif-row').classList.add('hidden');
  if($('#post-gif-toggle'))$('#post-gif-toggle').classList.remove('active');
  if($('#post-gif-status'))$('#post-gif-status').textContent='escolha um GIF do AVESSO, envie arquivo ou cole link direto.';
  state.postMediaFile=null;
  if($('#post-media-link'))$('#post-media-link').value='';
  if($('#post-media-link-row'))$('#post-media-link-row').classList.add('hidden');
  if($('#post-media-link-toggle'))$('#post-media-link-toggle').classList.remove('active');
  if($('#post-media-link-status'))$('#post-media-link-status').textContent='link reconhecido vira player, não caça-clique';
  const mediaLabel=media_kind==='youtube'?'Vídeo do YouTube incorporado ao feed.':media_kind==='spotify'?'Spotify incorporado ao feed.':media_kind==='video'?'Vídeo entregue ao feed.':media_kind==='audio'?'Áudio entregue ao feed.':gifSelected?'GIF entregue ao feed. A internet de 2004 exigiu royalties emocionais.':image_url?'Imagem entregue ao feed. Sem moldura de influencer.':(directed?'Mensagem entregue.':'Publicado para a comunidade. Sem placar, com conversa.');
  toast(mediaLabel);
  trackAction(media_kind?`${media_kind}_posted`:gifSelected?'gif_posted':image_url?'image_posted':'post_created','composer',{directed,media_kind});
  if(isFeedTab())loadFeed();
  loadImpact();
  if(createdPost?.id)setTimeout(()=>askAlgoFeedReview(image_url?'image_posted':'post_created',createdPost.id),900);
};


const PROFILE_CACHE_TTL=45000;
const profileLookupCache=new Map();
const profileLiteCache=new Map();

function cacheProfileLite(profile){
  if(!profile?.id)return;
  profileLiteCache.set(profile.id,{value:{
    id:profile.id,
    display_name:profile.display_name,
    handle:profile.handle,
    avatar_url:profile.avatar_url
  },expiresAt:Date.now()+PROFILE_CACHE_TTL});
}
function primeProfileLookup(profile){
  if(!profile?.id)return;
  profileLookupCache.set(profile.id,{value:profile,expiresAt:Date.now()+PROFILE_CACHE_TTL});
  cacheProfileLite(profile);
}
async function liteProfilesByIds(ids=[]){
  const unique=[...new Set(ids.filter(Boolean))];
  const out={};
  const missing=[];
  const now=Date.now();
  for(const id of unique){
    const cached=profileLiteCache.get(id);
    if(cached&&cached.expiresAt>now)out[id]=cached.value;
    else missing.push(id);
  }
  if(missing.length){
    let data=null;
    try{({data}=await withFeedTimeout(supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',missing),4000));}catch(err){console.warn('AVESSO feed profiles',err);}
    for(const profile of data||[]){
      cacheProfileLite(profile);
      out[profile.id]=profile;
    }
  }
  return out;
}

function withFeedTimeout(promise,ms=8000){
  return Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error('feed_timeout')),ms))]);
}
async function loadThreadData(posts){
  const ids=posts.map(p=>p.id);
  if(!ids.length)return{responses:{},characters:{},reactions:{}};
  const settled=await Promise.allSettled([
    withFeedTimeout(supabase.from('responses').select('id,post_id,author_id,body,created_at').in('post_id',ids).order('created_at',{ascending:true}),4000),
    withFeedTimeout(supabase.from('post_reactions').select('post_id,user_id,reaction,created_at').in('post_id',ids),4000),
    withFeedTimeout(supabase.from('character_interactions').select('id,post_id,character_id,body,created_at,source,visibility,metadata,expires_at').in('post_id',ids).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order('created_at',{ascending:true}),4000)
  ]);
  const [responsesRes,reactionsRes,characterRes]=settled.map(r=>r.status==='fulfilled'?r.value:{data:null,error:r.reason});
  for(const r of settled)if(r.status==='rejected')console.warn('AVESSO feed thread',r.reason);
  const responses=(responsesRes.data||[]).filter(r=>!isPeerBlocked(r.author_id));
  const reactions=(reactionsRes.data||[]).filter(r=>!isPeerBlocked(r.user_id));
  const characterReplies=(characterRes.data||[]).filter(x=>x.post_id);
  const profileIds=[...new Set(responses.map(r=>r.author_id).filter(Boolean))];
  const profiles=await liteProfilesByIds(profileIds);
  const byPost={},charactersByPost={},reactionsByPost={};
  for(const r of responses)(byPost[r.post_id]??=[]).push({...r,author:profiles[r.author_id]});
  for(const x of characterReplies)(charactersByPost[x.post_id]??=[]).push({...x,character:state.world.charactersById[x.character_id]});
  for(const x of reactions)(reactionsByPost[x.post_id]??=[]).push(x);
  return{responses:byPost,characters:charactersByPost,reactions:reactionsByPost};
}

let feedRealtimeRefreshTimer=null;
let feedRealtimeDirty=false;
let feedThreadSnapshot={responses:{},characters:{},reactions:{}};
function scheduleFeedRefresh(delay=220){
  if(!isFeedTab())return;
  feedRealtimeDirty=true;
  if(document.hidden)return;
  clearTimeout(feedRealtimeRefreshTimer);
  feedRealtimeRefreshTimer=setTimeout(()=>{
    feedRealtimeRefreshTimer=null;
    if(!isFeedTab())return;
    feedRealtimeDirty=false;
    loadFeed();
  },Math.max(60,Number(delay)||220));
}

let feedLoadInFlight=false;
let feedLoadQueued=false;
async function loadFeed(options={}){
  // Uma carga por vez: refresh realtime durante uma carga não reinicia
  // o feed do zero (era o que mantinha o skeleton para sempre quando
  // eventos chegavam em sequência); agenda uma única recarga ao fim.
  if(feedLoadInFlight){feedLoadQueued=true;return;}
  feedLoadInFlight=true;
  try{await loadFeedInner(options);}
  finally{
    feedLoadInFlight=false;
    if(feedLoadQueued){feedLoadQueued=false;if(isFeedTab())loadFeed();}
  }
}
async function loadFeedInner({append=false}={}){
  if(!isFeedTab())return;
  if(append&&(!state.feedHasMore||state.feedLoadingMore))return;
  const viewVersion=state.viewVersion;
  const requestedTab=state.tab;
  const status=$('#feed-status');
  if(!append){
    state.feedCursor=null;state.feedHasMore=true;
    // Não apaga os posts já na tela durante o refresh: skeleton só
    // quando a lista está realmente vazia.
    const listEmpty=!$('#feed-list')?.children?.length;
    if(listEmpty){
      state.feedLoadedPosts=[];
      feedThreadSnapshot={responses:{},characters:{},reactions:{}};
      status.classList.remove('hidden');
      status.textContent='carregando o que acabou de acontecer...';
    }
    algoSay('feed_loading');
  }else{
    state.feedLoadingMore=true;
    const more=$('#feed-load-more');if(more){more.disabled=true;more.textContent='buscando o passado...';}
  }

  let query=supabase.from('feed_attention').select('*');
  if(requestedTab==='quiet')query=query.eq('response_count',0);
  if(requestedTab==='sent')query=query.eq('author_id',state.profile.id);
  if(append&&state.feedCursor)query=query.lt('created_at',state.feedCursor);

  const configuredBase=Math.max(10,Math.min(40,Number(state.siteSettings?.feed_settings?.page_size)||20));
  const configured=window.matchMedia?.('(max-width:820px)').matches?Math.min(configuredBase,12):configuredBase;
  const fetchSize=configured+1;
  // Erro de rede (fetch rejeitado) vira `error` em vez de travar o
  // loadFeed: sem este try/catch, o await lança, o status fica preso
  // em "carregando..." e a lista nunca renderiza.
  let data,error;
  try{
    ({data,error}=await withFeedTimeout(query.order('created_at',{ascending:false}).limit(fetchSize)));
  }catch(thrown){
    error=thrown;
  }

  if(viewVersion!==state.viewVersion||state.tab!==requestedTab||!isFeedTab()){state.feedLoadingMore=false;return;}
  if(error){
    state.feedLoadingMore=false;
    if(append){const more=$('#feed-load-more');if(more){more.disabled=false;more.textContent='carregar mais';}return toast('O passado se recusou a carregar. Tente de novo.');}
    const cached=readFeedCache(requestedTab);
    if(cached?.posts?.length){
      state.feedLoadedPosts=cached.posts;
      state.feedHasMore=false;
      status.classList.remove('hidden');
      status.textContent='MODO OFFLINE // mostrando o último feed salvo neste aparelho.';
      renderFeed(cached.posts,cached.threadData||{responses:{},characters:{},reactions:{}});
      return;
    }
    status.textContent=navigator.onLine?'O feed falhou. Até o anti-algoritmo tem segunda-feira.':'SEM REDE // mostrando o que já estava salvo quando possível.';
    status.classList.remove('hidden');
    renderFeedError();
    if(!navigator.onLine)setConnectionHealth('offline');
    algoSay('feed_error');
    return;
  }

  const raw=(data||[]);
  state.feedHasMore=raw.length>configured;
  const page=raw.slice(0,configured).filter(p=>!isPeerBlocked(p.author_id)&&!isPeerBlocked(p.recipient_id));
  if(page.length)state.feedCursor=page[page.length-1].created_at;
  const known=new Set(state.feedLoadedPosts.map(p=>p.id));
  const newPage=append?page.filter(p=>!known.has(p.id)):page;
  const merged=append?[...state.feedLoadedPosts,...newPage]:page;
  state.feedLoadedPosts=merged;

  // Render progressivo: os posts aparecem assim que a consulta
  // principal volta. Perfis/respostas/reações enriquecem depois, em
  // paralelo e com timeout curto — no celular, esperar tudo em série
  // deixava o skeleton preto por até ~60s (15s por etapa).
  if(viewVersion===state.viewVersion&&state.tab===requestedTab&&isFeedTab()){
    status.classList.add('hidden');
    renderFeed(merged,append?feedThreadSnapshot:{responses:{},characters:{},reactions:{}});
  }
  const profileIds=[...new Set(merged.flatMap(p=>[p.author_id,p.recipient_id]).filter(Boolean))];
  const [profilesResult,threadResult]=await Promise.allSettled([
    liteProfilesByIds(profileIds),
    loadThreadData(append?newPage:merged)
  ]);
  const feedProfiles=profilesResult.status==='fulfilled'?profilesResult.value:{};
  if(profilesResult.status==='rejected')console.warn('AVESSO feed profiles',profilesResult.reason);
  merged.forEach(p=>{p.author_avatar_url=feedProfiles[p.author_id]?.avatar_url||null;p.recipient_avatar_url=feedProfiles[p.recipient_id]?.avatar_url||null;});
  let freshThreadData={responses:{},characters:{},reactions:{}};
  if(threadResult.status==='fulfilled')freshThreadData=threadResult.value;
  else console.warn('AVESSO feed thread',threadResult.reason);
  if(append){
    feedThreadSnapshot={
      responses:{...feedThreadSnapshot.responses,...freshThreadData.responses},
      characters:{...feedThreadSnapshot.characters,...freshThreadData.characters},
      reactions:{...feedThreadSnapshot.reactions,...freshThreadData.reactions}
    };
  }else feedThreadSnapshot=freshThreadData;
  const threadData=feedThreadSnapshot;

  if(viewVersion!==state.viewVersion||state.tab!==requestedTab||!isFeedTab()){state.feedLoadingMore=false;return;}
  state.feedLoadingMore=false;
  status.classList.add('hidden');
  renderFeed(merged,threadData);
  if(!append)saveFeedCache(requestedTab,merged,threadData);
  try{const towerBox=$('#tower-live');if(towerBox&&!towerBox.children.length)renderTowerEventCard();}catch(err){console.warn('AVESSO tower card',err);}

  if(!append&&merged.some(p=>p.response_count===0)){
    algoSay('feed_attention');
    if(state.tab==='feed')setTimeout(()=>{
      if(state.tab==='feed'&&viewVersion===state.viewVersion)
        maybeWorldCharacter('feed_attention',{character:'algo',surface:'feed',action_type:'feed_attention'},.035,12*60*1000);
    },2600);
  }else if(!append&&merged.length)algoSay('feed_default');
}
// Estado de erro do feed, com retry. Chamado pelo ramo de erro de
// loadFeed (sem cache). O próximo load com sucesso re-renderiza
// #feed-list via renderFeed e o card some sozinho.
function renderFeedError(){
  if(!isFeedTab())return;
  const list=$('#feed-list');
  if(!list)return;
  list.innerHTML='<div class="feed-status" data-feed-error>o feed falhou, tente de novo <button type="button" data-feed-retry>tentar de novo</button></div>';
  list.querySelector('[data-feed-retry]')?.addEventListener('click',()=>loadFeed());
}
function renderFeed(posts,threadData={responses:{},characters:{},reactions:{}}){
  if(!isFeedTab())return;
  try{renderFeedInner(posts,threadData);}
  catch(err){
    console.error('AVESSO renderFeed',err);
    logClientError('renderFeed: '+(err?.message||err),{type:'render_feed'});
    const status=$('#feed-status');
    if(status)status.classList.add('hidden');
    renderFeedError();
  }
}
function renderFeedInner(posts,threadData={responses:{},characters:{},reactions:{}}){
  const list=$('#feed-list');
  if(!posts.length){
    list.innerHTML='<div class="feed-status" data-feed-empty>nada por aqui ainda</div>';
    algoSay('feed_empty');return;
  }
  list.innerHTML=posts.map((p,postIndex)=>{
    const responses=threadData.responses[p.id]||[];
    const characterReplies=threadData.characters[p.id]||[];
    const characterReactions=characterReplies.filter(x=>x.metadata?.interaction_kind==='reaction'&&x.metadata?.reaction);
    const characterComments=characterReplies.filter(x=>x.metadata?.interaction_kind!=='reaction');
    const reactionRows=threadData.reactions[p.id]||[];
    const conversation=[
      ...responses.map(x=>({...x,type:'human'})),
      ...characterComments.map(x=>({...x,type:'character'}))
    ].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
    const conversationHtml=conversation.length?`<section class="conversation-thread">
      <header><span>CONVERSA // ${conversation.length} ${conversation.length===1?'RESPOSTA':'RESPOSTAS'}</span><small>sem hierarquia. conceito quase ofensivo.</small></header>
      <div class="conversation-list">${conversation.map(item=>{
        if(item.type==='character'){
          const c=item.character||{};
          return `<article class="conversation-item character-conversation">${characterVisual(c,'conversation-character')}<div><div class="conversation-author"><b>${escapeHtml(c.name||'Habitante')}</b><span>HABITANTE · ${ago(item.created_at)}</span></div><p>${renderEmoticonText(item.body)}</p></div></article>`;
        }
        return `<article class="conversation-item"><button class="mini-avatar profile-avatar-button" data-profile-id="${item.author_id}">${avatarHtml(item.author?.avatar_url,item.author?.display_name||'?')}</button><div><div class="conversation-author"><button class="user-link" data-profile-id="${item.author_id}">${identityNameHtml(item.author_id,item.author?.display_name||'alguém')}</button><span>@${escapeHtml(item.author?.handle||'...')} · ${ago(item.created_at)}</span></div><p>${escapeHtml(item.body)}</p></div></article>`;
      }).join('')}</div></section>`:'';
    const reactionHtml=ACID_REACTIONS.map(([id,icon,label])=>{
      const rows=reactionRows.filter(x=>x.reaction===id);
      const botRows=characterReactions.filter(x=>x.metadata?.reaction===id);
      const active=rows.some(x=>x.user_id===state.profile.id);
      const total=rows.length+botRows.length;
      return `<button class="acid-reaction ${active?'active':''}" data-react-post="${p.id}" data-reaction="${id}" aria-pressed="${active}"><span>${icon}</span><em>${label}</em>${total?` <b>${total}</b>`:''}${botRows.length?'<i class="character-reaction-mark" title="ALGO reagiu">ALGO</i>':''}</button>`;
    }).join('');
    const ownReaction=ACID_REACTIONS.find(([id])=>reactionRows.some(x=>x.reaction===id&&x.user_id===state.profile.id));
    const reactionTotal=reactionRows.length+characterReactions.length;
    // Resumo compacto do gatilho (mobile): até 3 ícones das reações
    // que realmente existem neste post, da mais usada para a menos.
    // Sem reação nenhuma, volta o ♥ genérico de "reagir".
    const reactionIcons=ACID_REACTIONS
      .map(([id,icon])=>[icon,reactionRows.filter(x=>x.reaction===id).length+characterReactions.filter(x=>x.metadata?.reaction===id).length])
      .filter(([,count])=>count>0)
      .sort((a,b)=>b[1]-a[1])
      .slice(0,3)
      .map(([icon])=>icon)
      .join('');
    const reactionTrigger=`<span aria-hidden="true">${reactionIcons||'♥'}</span><b>${ownReaction?ownReaction[2]:'reagir'}</b>`;
    const reactionTray=`<div class="reaction-shell ${ownReaction?'has-reaction':''}">
      <button type="button" class="reaction-trigger" data-reaction-toggle="${p.id}" aria-expanded="false" aria-haspopup="true" aria-label="Abrir reações">${reactionTrigger}${reactionTotal?`<small>${reactionTotal}</small>`:''}</button>
      <div class="acid-reactions" aria-label="Reações do Avesso"><div class="acid-reactions-head" aria-hidden="true"><span></span><b>reagir // sem curtida genérica</b></div>${reactionHtml}</div>
    </div>`;
    const turned=Boolean(p.reshare_post_id||p.reshare_photo_id);
    const ownerActions=p.author_id===state.profile.id?`<div class="post-owner-actions">${turned?'':'<button data-post-edit="'+p.id+'">editar</button>'}<button class="danger" data-post-delete="${p.id}">apagar</button></div>`:'';
    const turnedBadge=turned?`<div class="post-turned-badge"><span>↻ VIRADO DO AVESSO</span><b>original: @${escapeHtml(p.reshare_author_handle||'alguém')}</b><small>virado por @${escapeHtml(p.author_handle||'alguém')}</small></div>`:'';
    const effectiveImage=p.image_url?postImageSrc(p.image_url):(p.reshare_photo_storage_path?publicAlbumUrl(p.reshare_photo_storage_path):'');
    const effectiveGif=Boolean(p.image_url&&isGifPostImage(p.image_url));
    // Cards que chegam durante a construção do login entram em sequência.
    const buildIn=document.documentElement.dataset.loginFx==='build'?` avesso-login-build-item" style="--avesso-build-delay:${Math.min(postIndex,7)*130}ms`:'';
    return `<article class="post-card${buildIn}" data-post-card="${p.id}">
      <div class="post-route"><button class="mini-avatar profile-avatar-button" data-profile-id="${p.author_id}">${avatarHtml(p.author_avatar_url,p.author_name)}</button><button class="user-link" data-profile-id="${p.author_id}">${identityNameHtml(p.author_id,p.author_name)}</button><span class="arrow">→</span><span>${p.recipient_id?escapeHtml(p.recipient_name||'pessoa'):'comunidade'}</span><span class="post-meta">${ago(p.created_at)} · ${p.response_count} resposta${p.response_count===1?'':'s'}</span></div>
      ${ownerActions}
      ${turnedBadge}
      <p class="post-body" data-post-body="${p.id}">${renderEmoticonText(p.body)}</p>
      ${p.author_id===state.profile.id?`<div class="post-edit-panel hidden" data-post-edit-panel="${p.id}"><textarea maxlength="420">${escapeHtml(p.body)}</textarea>${['youtube','spotify'].includes(p.media_kind)?`<input type="url" data-post-media-link-edit="${p.id}" value="${escapeAttr(externalMediaShareUrl(p.media_url))}" placeholder="link do YouTube ou Spotify">`:''}<div><button data-post-save="${p.id}">salvar edição</button><button data-post-cancel="${p.id}">cancelar</button></div></div>`:''}
      ${effectiveImage?`<figure class="post-image ${effectiveGif?'post-gif':''}"><img class="post-image-open" ${p.reshare_photo_id?`data-photo-open="${p.reshare_photo_id}"`:`data-feed-image-open="${p.id}"`} src="${escapeAttr(effectiveImage)}" alt="${effectiveGif?'GIF':'Imagem'} publicado por ${escapeAttr(p.author_name)}" loading="${postIndex<2?'eager':'lazy'}" decoding="async" fetchpriority="${postIndex<1?'high':'auto'}"></figure>`:''}
      ${feedMediaHtml(p.media_url,p.media_kind)}
      ${reactionTray}
      ${conversationHtml}
      <div class="post-actions"><button data-reply-toggle="${p.id}">↳ entrar na conversa</button><button class="turn-feed-button" data-turn-post="${p.id}">↻ virar no feed</button>${p.response_count===0&&state.siteSettings?.feed_settings?.show_attention_tag!==false?'<span class="need-tag">PRECISA DE ATENÇÃO</span>':''}</div>
      <div class="inline-reply hidden" data-reply-box="${p.id}"><label>RESPOSTA // fale com a pessoa, não com a métrica</label><textarea maxlength="420" placeholder="Escreva algo que valha o espaço que ocupa."></textarea><div class="reply-emoticon-row"><button type="button" data-reply-emoticons="${p.id}" aria-haspopup="true" aria-expanded="false" aria-controls="reply-emoticon-palette-${p.id}">☻ avessícones</button><div class="feed-emoticon-palette hidden" id="reply-emoticon-palette-${p.id}" data-reply-emoticon-palette="${p.id}"></div></div><div><button data-reply-send="${p.id}">publicar resposta</button><button data-reply-cancel="${p.id}">cancelar</button></div></div>
    </article>`;
  }).join('');
  $$('[data-reply-toggle]').forEach(b=>b.onclick=()=>{
    const box=document.querySelector(`[data-reply-box="${b.dataset.replyToggle}"]`);
    box?.classList.toggle('hidden');box?.querySelector('textarea')?.focus();
  });
  $$('[data-reply-cancel]').forEach(b=>b.onclick=()=>document.querySelector(`[data-reply-box="${b.dataset.replyCancel}"]`)?.classList.add('hidden'));
  // Avessícones da resposta: delegação única em setupFeedEmoticons.
  $$('[data-reply-send]').forEach(b=>b.onclick=()=>sendReply(b.dataset.replySend));
  $$('[data-reaction-toggle]').forEach(b=>b.onclick=e=>{
    e.stopPropagation();
    const shell=b.closest('.reaction-shell');
    const opening=!shell?.classList.contains('open');
    document.querySelectorAll('.reaction-shell.open').forEach(other=>{
      if(other!==shell){
        other.classList.remove('open');
        other.querySelector('[data-reaction-toggle]')?.setAttribute('aria-expanded','false');
      }
    });
    shell?.classList.toggle('open',opening);
    b.setAttribute('aria-expanded',String(opening));
  });
  $$('[data-react-post]').forEach(b=>b.onclick=e=>{
    e.stopPropagation();
    const shell=b.closest('.reaction-shell');
    shell?.classList.remove('open');
    shell?.querySelector('[data-reaction-toggle]')?.setAttribute('aria-expanded','false');
    toggleReaction(b.dataset.reactPost,b.dataset.reaction,b.classList.contains('active'));
  });
  if(!document.documentElement.dataset.reactionDismissBound){
    document.documentElement.dataset.reactionDismissBound='1';
    const closeReactionSheets=()=>{
      document.querySelectorAll('.reaction-shell.open').forEach(shell=>{
        shell.classList.remove('open');
        const t=shell.querySelector('[data-reaction-toggle]');
        if(t&&t.getAttribute('aria-expanded')!=='false')t.setAttribute('aria-expanded','false');
      });
    };
    document.addEventListener('click',e=>{
      if(e.target.closest('.reaction-shell'))return;
      closeReactionSheets();
    });
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape')closeReactionSheets();
    });
  }
  $$('[data-post-edit]').forEach(b=>b.onclick=()=>document.querySelector(`[data-post-edit-panel="${b.dataset.postEdit}"]`)?.classList.remove('hidden'));
  $$('[data-post-cancel]').forEach(b=>b.onclick=()=>document.querySelector(`[data-post-edit-panel="${b.dataset.postCancel}"]`)?.classList.add('hidden'));
  $$('[data-post-save]').forEach(b=>b.onclick=()=>savePostEdit(b.dataset.postSave));
  $$('[data-post-delete]').forEach(b=>b.onclick=()=>deleteOwnPost(b.dataset.postDelete));
  $$('[data-turn-post]').forEach(b=>b.onclick=()=>turnPostToFeed(b.dataset.turnPost));
  $$('[data-photo-open]').forEach(img=>img.onclick=()=>openAlbumPhotoViewer(img.dataset.photoOpen));
  $$('[data-feed-image-open]').forEach(img=>img.onclick=()=>openFeedImageViewer(img.dataset.feedImageOpen));
  $$('[data-embed-load]').forEach(btn=>btn.onclick=()=>{
    const iframe=document.createElement('iframe');
    iframe.src=btn.dataset.embedLoad;
    iframe.title=btn.dataset.embedKind==='youtube'?'Vídeo do YouTube':'Conteúdo do Spotify';
    iframe.loading='lazy';
    iframe.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.allowFullscreen=true;
    if(btn.dataset.embedKind==='youtube')iframe.referrerPolicy='strict-origin-when-cross-origin';
    btn.replaceWith(iframe);
  });
  if(state.feedHasMore){
    const more=document.createElement('button');
    more.id='feed-load-more';
    more.type='button';
    more.className='feed-load-more';
    more.textContent='carregar mais';
    more.onclick=()=>loadFeed({append:true});
    list.appendChild(more);
  }else if(posts.length){
    const end=document.createElement('div');
    end.className='feed-end-marker';
    end.textContent='fim do feed // milagrosamente existe um fundo';
    list.appendChild(end);
  }
}
async function savePostEdit(postId){
  const panel=document.querySelector(`[data-post-edit-panel="${CSS.escape(postId)}"]`);
  const body=String(panel?.querySelector('textarea')?.value||'').trim();
  if(body.length<1)return toast('A postagem precisa ter pelo menos 1 caractere.');
  if(body.length>420)return toast('Até 420 caracteres. A parede do AVESSO não virou tese.');
  const patch={body,edited_at:new Date().toISOString()};
  const linkInput=panel?.querySelector('[data-post-media-link-edit]');
  if(linkInput){
    const parsed=parseExternalMediaLink(linkInput.value);
    if(!parsed)return toast('O link editado precisa ser do YouTube ou Spotify.');
    patch.media_url=parsed.url;patch.media_kind=parsed.kind;
  }
  const {error}=await supabase.from('posts').update(patch).eq('id',postId).eq('author_id',state.profile.id);
  if(error)return toast('A edição não foi salva.');
  toast('Post editado. A internet aceitou uma rara correção.');
  if(isFeedTab())loadFeed();
}
function storagePathFromPublicUrl(raw,bucket){
  try{
    const url=new URL(raw);
    const marker=`/storage/v1/object/public/${bucket}/`;
    const index=url.pathname.indexOf(marker);
    if(index<0)return null;
    return decodeURIComponent(url.pathname.slice(index+marker.length));
  }catch{return null;}
}
async function deleteOwnPost(postId){
  if(!postId)return;
  const confirmed=await confirmDialog({code:'FEED // APAGAR POST',title:'Apagar esta postagem?',message:'Respostas e reações ligadas a ela também podem desaparecer.',confirmLabel:'apagar postagem'});
  if(!confirmed)return;
  const {data:post,error:fetchError}=await supabase.from('posts').select('id,author_id,image_url,media_url,media_kind').eq('id',postId).eq('author_id',state.profile.id).maybeSingle();
  if(fetchError||!post)return toast('Não encontrei essa postagem como sua.');
  const {error}=await supabase.from('posts').delete().eq('id',postId).eq('author_id',state.profile.id);
  if(error)return toast('A postagem se recusou a desaparecer.');
  const imagePath=storagePathFromPublicUrl(post.image_url,'post-images');
  if(imagePath?.startsWith(`${state.profile.id}/`))supabase.storage.from('post-images').remove([imagePath]).catch(()=>{});
  if(['audio','video'].includes(post.media_kind)){
    const mediaPath=storagePathFromPublicUrl(post.media_url,'avesso-media');
    if(mediaPath?.startsWith(`${state.profile.id}/`))supabase.storage.from('avesso-media').remove([mediaPath]).catch(()=>{});
  }
  toast('Postagem apagada. Sem cerimônia de despedida.');
  if(isFeedTab())loadFeed();
  loadImpact();
}
function optimisticPostReaction(postId,reaction,wasActive){
  const shell=document.querySelector(`[data-post-card="${CSS.escape(String(postId))}"] .reaction-shell`);
  if(!shell)return;
  const buttons=[...shell.querySelectorAll('[data-react-post]')];
  const target=buttons.find(b=>b.dataset.reaction===reaction);
  const prior=buttons.find(b=>b.classList.contains('active'));
  if(prior&&prior!==target){
    prior.classList.remove('active');prior.setAttribute('aria-pressed','false');
    const count=prior.querySelector('b');if(count){const next=Math.max(0,Number(count.textContent||0)-1);count.textContent=next||'';if(!next)count.remove();}
  }
  if(target){
    const nextActive=!wasActive;
    target.classList.toggle('active',nextActive);
    target.setAttribute('aria-pressed',String(nextActive));
    let count=target.querySelector('b');
    const current=Number(count?.textContent||0);
    const next=Math.max(0,current+(nextActive?1:-1));
    if(next&&!count){count=document.createElement('b');target.appendChild(count);}
    if(count){count.textContent=next||'';if(!next)count.remove();}
    const meta=ACID_REACTIONS.find(x=>x[0]===reaction);
    const trigger=shell.querySelector('.reaction-trigger');
    if(trigger){
      // Reconstrói o mesmo resumo do render: até 3 ícones reais +
      // frase da própria reação (ou "reagir") + total. Antes o
      // innerHTML apagava a contagem do gatilho a cada toque.
      const summary=buttons
        .map(b=>[ACID_REACTIONS.find(x=>x[0]===b.dataset.reaction)?.[1]||'',Number(b.querySelector('b')?.textContent||0)])
        .filter(([icon,count])=>icon&&count>0)
        .sort((a,b)=>b[1]-a[1]);
      const total=summary.reduce((sum,[,count])=>sum+count,0);
      const icons=summary.slice(0,3).map(([icon])=>icon).join('')||'♥';
      trigger.innerHTML=`<span aria-hidden="true">${icons}</span><b>${nextActive?escapeHtml(meta?.[2]||'reagiu'):'reagir'}</b>${total?`<small>${total}</small>`:''}`;
      shell.classList.toggle('has-reaction',nextActive);
    }
  }
}
async function toggleReaction(postId,reaction,active){
  if(!ACID_REACTIONS.some(x=>x[0]===reaction))return;
  optimisticPostReaction(postId,reaction,active);
  let error;
  if(active){
    ({error}=await supabase.from('post_reactions').delete().eq('post_id',postId).eq('user_id',state.profile.id));
  }else{
    ({error}=await supabase.from('post_reactions').upsert({post_id:postId,user_id:state.profile.id,reaction,updated_at:new Date().toISOString()},{onConflict:'post_id,user_id'}));
  }
  if(error){
    optimisticPostReaction(postId,reaction,!active);
    return rateLimitToast(error,'A reação teve uma reação adversa.');
  }
  if(!active)dispatchPush('post_reaction',postId);
  trackAction('acid_reaction','feed',{post_id:postId,reaction:active?'remove':reaction});
}
function optimisticReplyNode(postId,body,localId){
  const card=document.querySelector(`[data-post-card="${CSS.escape(String(postId))}"]`);
  if(!card)return null;
  let thread=card.querySelector('.conversation-thread');
  if(!thread){
    thread=document.createElement('section');
    thread.className='conversation-thread';
    thread.innerHTML='<header><span>CONVERSA // 1 RESPOSTA</span><small>sem hierarquia. conceito quase ofensivo.</small></header><div class="conversation-list"></div>';
    card.querySelector('.post-actions')?.before(thread);
  }
  const list=thread.querySelector('.conversation-list');
  const item=document.createElement('article');
  item.className='conversation-item optimistic';
  item.dataset.optimisticReply=localId;
  item.innerHTML=`<span class="mini-avatar">${avatarHtml(state.profile.avatar_url,state.profile.display_name)}</span><div><div class="conversation-author"><b>${identityNameHtml(state.profile.id,state.profile.display_name)}</b><span>@${escapeHtml(state.profile.handle)} · enviando...</span></div><p>${escapeHtml(body)}</p></div>`;
  list?.appendChild(item);
  const meta=card.querySelector('.post-meta');
  if(meta){
    const match=String(meta.textContent||'').match(/(\d+)\s+resposta/);
    if(match){
      const next=Number(match[1])+1;
      meta.textContent=meta.textContent.replace(/\d+\s+respostas?/,next+' resposta'+(next===1?'':'s'));
    }
  }
  return item;
}
async function sendReply(post_id){
  const box=document.querySelector(`[data-reply-box="${post_id}"]`);
  const input=box?.querySelector('textarea');
  const body=input?.value.trim()||'';
  if(body.length<2)return toast('A resposta precisa de pelo menos 2 caracteres.');
  const localId=crypto.randomUUID();
  const optimistic=optimisticReplyNode(post_id,body,localId);
  input.value='';
  box?.classList.add('hidden');
  const {data:replyRow,error}=await supabase.from('responses').insert({post_id,author_id:state.profile.id,body}).select('id,created_at').single();
  if(error){
    optimistic?.remove();
    input.value=body;
    box?.classList.remove('hidden');
    return toast(error.code==='P0001'?'Você está respondendo rápido demais. Espere um pouco.':'A resposta caiu no vazio. Tente novamente.');
  }
  if(optimistic){
    optimistic.classList.remove('optimistic');
    optimistic.removeAttribute('data-optimistic-reply');
    const stamp=optimistic.querySelector('.conversation-author span');
    if(stamp)stamp.textContent=`@${state.profile.handle} · agora`;
  }
  dispatchPush('post_reply',replyRow?.id);
  toast('Resposta publicada. Agora ela aparece na conversa, como seria razoável esperar.');
  trackAction('reply_created','feed',{post_id});
  setTimeout(()=>askAlgoFeedReview('reply_created',post_id),1100);
}

async function loadImpact(){const {count}=await supabase.from('posts').select('*',{count:'exact',head:true}).eq('author_id',state.profile.id);$('#impact-number').textContent=count||0;}
function adminPresenceLabel(profile){
  const view=presenceView(profile||{});
  return view.mode==='online'?'online':view.mode==='away'?'ausente':'offline';
}
function adminReportStatusOptions(current){
  return ['aberto','em_analise','resolvido','descartado'].map(value=>{
    const label={aberto:'aberto',em_analise:'em análise',resolvido:'resolvido',descartado:'descartado'}[value];
    return '<option value="'+value+'" '+(current===value?'selected':'')+'>'+label+'</option>';
  }).join('');
}
async function setAdminReportStatus(reportId,status){
  if(!state.isAdmin||!reportId)return;
  const {error}=await supabase.rpc('admin_set_report_status',{p_report_id:reportId,p_status:status});
  if(error)return toast('O status da denúncia não foi salvo.');
  toast('Denúncia atualizada.');
  renderAdminDashboard();
}
async function saveAdminWorldControls(){
  if(!state.isAdmin)return;
  const events=Boolean($('#admin-world-events')?.checked);
  const interventions=Boolean($('#admin-world-interventions')?.checked);
  const message=String($('#admin-world-message')?.value||'').trim().slice(0,240);
  const button=$('#admin-world-save');if(button)button.disabled=true;
  const {data,error}=await supabase.rpc('admin_set_world_controls',{
    p_events:events,
    p_interventions:interventions,
    p_message:message
  });
  if(button)button.disabled=false;
  if(error)return toast('Os controles do mundo recusaram autoridade. Poético, mas inadequado.');
  state.world.settings=data||state.world.settings;
  toast('Controles do Mundo do AVESSO atualizados.');
  renderAdminDashboard();
}

function adminApplyPreset(name){
  const presets={
    avesso:{bg:'#090b0c',panel:'#111517',panel2:'#191f21',ink:'#f5f3e8',muted:'#8e9999',line:'#293235',acid:'#d8ff3e',cyan:'#22d9ee',coral:'#ff5c4d',violet:'#9b7cff'},
    phosphor:{bg:'#020503',panel:'#07100a',panel2:'#0b170e',ink:'#dfffe6',muted:'#78a383',line:'#1e4b2a',acid:'#74ff4b',cyan:'#45ffc7',coral:'#ff695c',violet:'#9e7cff'},
    cyan:{bg:'#04080a',panel:'#071319',panel2:'#0c2028',ink:'#e8fbff',muted:'#7da5ad',line:'#1f4b56',acid:'#d8ff3e',cyan:'#28e8ff',coral:'#ff6a5f',violet:'#758dff'},
    magenta:{bg:'#0b050c',panel:'#160b18',panel2:'#231027',ink:'#fff0fb',muted:'#ad83a8',line:'#53204d',acid:'#d8ff3e',cyan:'#29e4ff',coral:'#ff655b',violet:'#ff59d6'}
  };
  const p=presets[name];if(!p)return;
  Object.entries(p).forEach(([key,value])=>{const input=$('#admin-color-'+key);if(input)input.value=value;});
  const preview={...(state.siteSettings||{}),
    color_bg:p.bg,color_panel:p.panel,color_panel2:p.panel2,color_ink:p.ink,color_muted:p.muted,
    color_line:p.line,color_acid:p.acid,color_cyan:p.cyan,color_coral:p.coral,color_violet:p.violet
  };
  applySiteSettings(preview);
}
async function saveAdminSiteSettings(){
  if(!state.isAdmin)return;
  const args={
    p_site_name:String($('#admin-site-name')?.value||'AVESSO').trim(),
    p_tagline:String($('#admin-site-tagline')?.value||'').trim(),
    p_color_bg:$('#admin-color-bg')?.value||'#090b0c',
    p_color_panel:$('#admin-color-panel')?.value||'#111517',
    p_color_panel2:$('#admin-color-panel2')?.value||'#191f21',
    p_color_ink:$('#admin-color-ink')?.value||'#f5f3e8',
    p_color_muted:$('#admin-color-muted')?.value||'#8e9999',
    p_color_line:$('#admin-color-line')?.value||'#293235',
    p_color_acid:$('#admin-color-acid')?.value||'#d8ff3e',
    p_color_cyan:$('#admin-color-cyan')?.value||'#22d9ee',
    p_color_coral:$('#admin-color-coral')?.value||'#ff5c4d',
    p_color_violet:$('#admin-color-violet')?.value||'#9b7cff',
    p_custom_css:String($('#admin-custom-css')?.value||'').slice(0,20000),
    p_announcement:String($('#admin-announcement')?.value||'').slice(0,240)
  };
  const btn=$('#admin-site-save');if(btn)btn.disabled=true;
  const {data,error}=await supabase.rpc('admin_update_site_settings',args);
  if(btn)btn.disabled=false;
  if(error)return toast('A aparência global não foi salva. O CSS ganhou consciência.');
  state.siteSettings=data||args;
  applySiteSettings(data||state.siteSettings);
  toast('Aparência global atualizada.');
  renderAdminDashboard();
}
async function adminToggleSuspension(userId,suspended){
  if(!state.isAdmin||!userId)return;
  let reason='';
  if(suspended){
    reason=prompt('Motivo da suspensão (fica no registro administrativo):','violação das regras do AVESSO')||'';
    if(!reason.trim())return;
  }
  const {error}=await supabase.rpc('admin_set_user_suspension',{p_user_id:userId,p_suspended:suspended,p_reason:reason,p_until:null});
  if(error)return toast('Não foi possível alterar a suspensão deste usuário.');
  toast(suspended?'Usuário suspenso. A rede continua sem tribunal de praça pública.':'Usuário reativado.');
  renderAdminDashboard();
}
async function adminSetRole(userId,role){
  if(state.adminRole!=='owner'||!userId)return;
  const {error}=await supabase.rpc('admin_set_user_role',{p_user_id:userId,p_role:role});
  if(error)return toast('A função administrativa não foi alterada.');
  toast(role==='none'?'Acesso administrativo removido.':'Papel administrativo atualizado.');
  renderAdminDashboard();
}
async function adminDeleteContent(kind,id){
  if(!state.isAdmin||!id)return;
  const rpc={post:'admin_delete_post',response:'admin_delete_response',photo:'admin_delete_photo',story:'admin_delete_story'}[kind];
  if(!rpc)return;
  if(!confirm('Remover este conteúdo da rede? A ação será registrada no log administrativo.'))return;
  const {error}=await supabase.rpc(rpc,{p_id:id});
  if(error)return toast(String(error.message||'').includes('protected_staff_content')?'Conteúdo de staff protegido: só o autor ou o owner pode remover.':'A moderação não conseguiu remover o conteúdo.');
  toast('Conteúdo removido pela moderação.');
  if(isFeedTab())loadFeed();
  renderAdminDashboard();
}
function adminContentCard(kind,row){
  const author='@'+escapeHtml(row.author_handle||'...');
  const body=escapeHtml(row.body||row.caption||('[ '+kind+' ]'));
  const media=kind==='photo'&&row.storage_path?'<img src="'+escapeAttr(publicAlbumUrl(row.storage_path))+'" alt="">':'';
  return '<article class="admin-content-card">'+media+'<div><header><b>'+author+'</b><small>'+ago(row.created_at)+'</small></header><p>'+body+'</p></div><button class="danger" data-admin-delete-kind="'+kind+'" data-admin-delete-id="'+escapeAttr(row.id)+'">remover</button></article>';
}
function adminAuditRow(row){
  const labels={
    update_site_settings:'aparência alterada',suspend_user:'usuário suspenso',restore_user:'usuário reativado',
    set_admin_role:'papel administrativo',delete_post:'post removido',delete_response:'resposta removida',
    delete_photo:'foto removida',delete_story:'story removido'
  };
  return '<div class="admin-audit-row"><b>'+escapeHtml(labels[row.action]||row.action||'ação')+'</b><span>'+escapeHtml(row.target_type||'sistema')+(row.target_id?' · '+escapeHtml(String(row.target_id).slice(0,12)):'')+'</span><time>'+ago(row.created_at)+'</time></div>';
}


function staffSectionAllowed(section,role=state.adminRole){
  const common=['overview','reports','monitoring','users','content','staff_chat'];
  const senior=['team'];
  const owner=['appearance','settings','cms','assets','characters','database','audit'];
  return common.includes(section)||(publicStaffRank(role)>=20&&senior.includes(section))||(role==='owner'&&owner.includes(section));
}
function publicStaffRank(role){return {moderator:10,senior_admin:20,owner:30}[role]||0;}
function dashboardNavItems(role){
  const items=[
    ['overview','⌂','Visão geral'],['reports','⚑','Denúncias'],['monitoring','⌁','Monitoramento'],
    ['users','◎','Usuários'],['content','▣','Conteúdo'],['staff_chat','↔','Chat interno']
  ];
  if(publicStaffRank(role)>=20)items.push(['team','♜','Equipe']);
  if(role==='owner')items.push(
    ['appearance','◈','Aparência'],['settings','⚙','Configurações'],['cms','▤','Páginas / CMS'],
    ['assets','▧','Arquivos'],['characters','☻','Habitantes'],
    ['database','▦','Banco de dados'],['audit','≣','Auditoria']
  );
  return items;
}
function staffRoleSelectHtml(user){
  if(state.adminRole!=='owner')return '<span class="staff-role-chip '+escapeAttr(user.staff_role||'user')+'">'+escapeHtml(staffRoleLabel(user.staff_role)||'Usuário')+'</span>';
  const self=user.id===state.profile.id;
  return '<select data-staff-role="'+escapeAttr(user.id)+'" '+(self?'disabled':'')+'>'+
    '<option value="none" '+(!user.staff_role?'selected':'')+'>Usuário</option>'+
    '<option value="moderator" '+(user.staff_role==='moderator'?'selected':'')+'>Moderador</option>'+
    '<option value="senior_admin" '+(user.staff_role==='senior_admin'?'selected':'')+'>Administrador-Sênior</option>'+
    '<option value="owner" '+(user.staff_role==='owner'?'selected':'')+'>Administrador Geral</option>'+
  '</select>';
}
function staffUserCard(user){
  const presence=adminPresenceLabel(user);
  const self=user.id===state.profile.id;
  const banLabel=user.suspended?'reativar':'suspender';
  return '<article class="staff-user-card '+(user.suspended?'is-suspended':'')+'">'+
    '<button class="staff-user-main" data-profile-id="'+escapeAttr(user.id)+'"><span class="admin-user-avatar">'+avatarHtml(user.avatar_url,user.display_name||'?')+'</span>'+
    '<span><b>'+identityNameHtml(user.id,user.display_name||'sem nome')+'</b><small>@'+escapeHtml(user.handle||'...')+' · '+presence+'</small>'+
    (user.status_message?'<em>'+escapeHtml(user.status_message)+'</em>':'')+'</span></button>'+
    '<div class="staff-user-meta">'+staffRoleSelectHtml(user)+(user.suspended?'<strong>SUSPENSO</strong>':'')+'</div>'+
    (!self?'<div class="staff-user-actions"><button data-staff-notice="'+escapeAttr(user.id)+'">notificar</button><button data-staff-ban="'+escapeAttr(user.id)+'" data-ban-active="'+(user.suspended?'1':'0')+'" class="'+(user.suspended?'restore':'danger')+'">'+banLabel+'</button></div>':'<span class="admin-self-tag">VOCÊ</span>')+
  '</article>';
}
function reportStatusOptions(current){
  const rows=[['aberto','aberto'],['em_analise','em análise'],['encaminhado','encaminhado'],['resolvido','resolvido'],['descartado','descartado'],['arquivado','arquivado']];
  return rows.map(([v,l])=>'<option value="'+v+'" '+(current===v?'selected':'')+'>'+l+'</option>').join('');
}
function staffReportCard(report,data){
  const target=report.reported_profile?.handle?'@'+report.reported_profile.handle:(report.post_id?'post '+String(report.post_id).slice(0,8):'conteúdo');
  const staff=Array.isArray(data.staff)?data.staff:[];
  const canForward=staff.length>1;
  return '<article class="staff-report-card priority-'+escapeAttr(report.priority||'normal')+'">'+
    '<header><div><span>'+escapeHtml(String(report.reason||'denúncia'))+'</span><b>'+escapeHtml(target)+'</b>'+
    '<small>por @'+escapeHtml(report.reporter?.handle||'...')+' · '+ago(report.created_at)+'</small></div>'+
    '<select data-report-status="'+escapeAttr(report.id)+'">'+reportStatusOptions(report.status)+'</select></header>'+
    '<p>'+escapeHtml(report.details||'sem detalhes')+'</p>'+
    (report.staff_notes?'<blockquote>'+escapeHtml(report.staff_notes)+'</blockquote>':'')+
    '<footer><button data-report-take="'+escapeAttr(report.id)+'">assumir</button>'+
    (canForward?'<label>encaminhar <select data-report-forward="'+escapeAttr(report.id)+'"><option value="">escolha...</option>'+staff.filter(x=>x.id!==state.profile.id).map(x=>'<option value="'+escapeAttr(x.id)+'">'+escapeHtml(staffRoleLabel(x.role))+' · @'+escapeHtml(x.handle)+'</option>').join('')+'</select></label>':'')+
    '</footer></article>';
}
function moderationAlertCard(row){
  return '<article class="moderation-alert-card severity-'+escapeAttr(row.severity||'alta')+'"><header><span>'+escapeHtml(row.severity||'alta')+'</span><b>'+escapeHtml(row.matched_term||'termo')+'</b><small>'+escapeHtml(row.source_type||'conteúdo')+' · '+ago(row.created_at)+'</small></header>'+
    '<p>'+escapeHtml(row.excerpt||'')+'</p><footer><span>@'+escapeHtml(row.user_handle||'...')+'</span><select data-alert-status="'+escapeAttr(row.id)+'">'+
    ['novo','em_analise','encaminhado','resolvido','ignorado'].map(v=>'<option value="'+v+'" '+(row.status===v?'selected':'')+'>'+v.replace('_',' ')+'</option>').join('')+
    '</select></footer></article>';
}
async function staffBanUser(userId,isBanned){
  if(isBanned){
    const reason=prompt('Motivo para reativar este usuário:','revisão concluída')||'';
    if(!reason.trim())return;
    const {error}=await supabase.rpc('staff_unban_user',{p_user_id:userId,p_reason:reason});
    if(error)return toast('Não foi possível reativar o usuário.');
    toast('Usuário reativado.');
  }else{
    const reason=prompt('Motivo da suspensão:','violação das regras do AVESSO')||'';
    if(!reason.trim())return;
    const period=prompt('Duração: permanente, 1h, 24h, 7d ou 30d','24h')||'';
    const mins={permanente:null,'1h':60,'24h':1440,'7d':10080,'30d':43200}[period.trim().toLowerCase()];
    if(mins===undefined)return toast('Use: permanente, 1h, 24h, 7d ou 30d.');
    const until=mins===null?null:new Date(Date.now()+mins*60000).toISOString();
    const {error}=await supabase.rpc('staff_ban_user',{p_user_id:userId,p_reason:reason,p_until:until});
    if(error)return toast('Não foi possível suspender este usuário.');
    toast(until?'Suspensão temporária aplicada.':'Suspensão por tempo indeterminado aplicada.');
  }
  renderAdminDashboard();
}
async function staffSendNotice(userId){
  const title=prompt('Título da notificação:','Aviso da equipe AVESSO')||'';
  if(!title.trim())return;
  const body=prompt('Mensagem para o usuário:','')||'';
  if(!body.trim())return;
  const {error}=await supabase.rpc('staff_send_user_notice',{p_user_id:userId,p_title:title,p_body:body,p_severity:'moderacao'});
  if(error)return toast('A notificação não foi enviada.');
  toast('Notificação enviada diretamente ao usuário.');
}
async function staffTakeReport(id){
  const {error}=await supabase.rpc('staff_assign_report',{p_report_id:id,p_assignee:state.profile.id});
  if(error)return toast('Não foi possível assumir a denúncia.');
  toast('Denúncia atribuída a você.');
  renderAdminDashboard();
}
async function staffForwardReport(id,assignee){
  if(!assignee)return;
  const note=prompt('Nota de encaminhamento:','')||'';
  const {error}=await supabase.rpc('staff_forward_report',{p_report_id:id,p_assignee:assignee,p_note:note});
  if(error)return toast('Não foi possível encaminhar a denúncia.');
  toast('Denúncia encaminhada.');
  renderAdminDashboard();
}
async function staffSetReportStatus(id,status){
  const {error}=await supabase.rpc('staff_set_report_status',{p_report_id:id,p_status:status});
  if(error)return toast('O status da denúncia não foi salvo.');
  renderAdminDashboard();
}
async function staffSetAlertStatus(id,status){
  const resolution=['resolvido','ignorado'].includes(status)?(prompt('Resolução / contexto:','')||''):'';
  const {error}=await supabase.rpc('staff_resolve_alert',{p_id:id,p_status:status,p_resolution:resolution});
  if(error)return toast('O alerta não foi atualizado.');
  renderAdminDashboard();
}
async function ownerSetStaffRole(userId,role){
  const {error}=await supabase.rpc('owner_set_user_role',{p_user_id:userId,p_role:role});
  if(error)return toast('O cargo não foi alterado.');
  await loadIdentityRegistry();
  toast('Cargo atualizado.');
  renderAdminDashboard();
}
async function seniorWarnModerator(userId){
  const reason=prompt('Motivo da advertência:','')||'';
  if(!reason.trim())return;
  const severity=prompt('Nível: observacao, advertencia ou grave','advertencia')||'advertencia';
  const {error}=await supabase.rpc('senior_warn_moderator',{p_user_id:userId,p_reason:reason,p_severity:severity});
  if(error)return toast('A advertência não foi registrada.');
  toast('Advertência registrada.');
  renderAdminDashboard();
}
async function seniorRevokeModerator(userId){
  const reason=prompt('Motivo para remover os privilégios de moderação:','')||'';
  if(!reason.trim())return;
  if(!confirm('Remover os privilégios deste moderador?'))return;
  const {error}=await supabase.rpc('senior_revoke_moderator',{p_user_id:userId,p_reason:reason});
  if(error)return toast('Os privilégios não foram removidos.');
  await loadIdentityRegistry();
  toast('Privilégios de moderação removidos.');
  renderAdminDashboard();
}
async function loadStaffChat(channel='all'){
  const host=$('#staff-chat-log');if(!host)return;
  const {data,error}=await supabase.from('staff_chat_messages').select('id,sender_id,channel,body,created_at').eq('channel',channel).order('created_at',{ascending:true}).limit(120);
  if(error){host.innerHTML='<p class="admin-empty">Canal indisponível para seu cargo.</p>';return;}
  const ids=[...new Set((data||[]).map(x=>x.sender_id))];
  let profiles={};
  if(ids.length){const {data:p}=await supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',ids);profiles=Object.fromEntries((p||[]).map(x=>[x.id,x]));}
  host.innerHTML=(data||[]).map(m=>{const p=profiles[m.sender_id]||{};return '<article class="staff-chat-message '+(m.sender_id===state.profile.id?'mine':'')+'"><span class="mini-avatar">'+avatarHtml(p.avatar_url,p.display_name||'?')+'</span><div><header>'+identityNameHtml(m.sender_id,p.display_name||'staff')+'<small>@'+escapeHtml(p.handle||'...')+' · '+ago(m.created_at)+'</small></header><p>'+escapeHtml(m.body)+'</p></div></article>';}).join('')||'<p class="admin-empty">Canal vazio. Até a equipe conseguiu silêncio.</p>';
  host.scrollTop=host.scrollHeight;
}
function stopStaffInternalRealtime(){
  if(state.staffInternalChannel){supabase.removeChannel(state.staffInternalChannel);state.staffInternalChannel=null;}
}
function startStaffInternalRealtime(){
  stopStaffInternalRealtime();
  if(!state.isAdmin)return;
  state.staffInternalChannel=supabase.channel('avesso-staff-chat-'+state.profile.id+'-'+Date.now())
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'staff_chat_messages'},payload=>{
      if(state.tab!=='admin'||state.staffSection!=='staff_chat')return;
      const selected=$('#staff-chat-channel')?.value||'all';
      if(payload.new?.channel===selected)loadStaffChat(selected);
    }).subscribe();
}
async function sendStaffChat(){
  const channel=$('#staff-chat-channel')?.value||'all';
  const input=$('#staff-chat-input');const body=String(input?.value||'').trim();
  if(!body)return;
  const {error}=await supabase.from('staff_chat_messages').insert({sender_id:state.profile.id,channel,body});
  if(error)return toast('Mensagem interna não enviada.');
  input.value='';
  loadStaffChat(channel);
}
async function ownerSaveTerm(){
  const term=String($('#mod-term')?.value||'').trim();if(term.length<2)return toast('Informe o termo.');
  const {error}=await supabase.rpc('owner_upsert_moderation_term',{
    p_id:null,p_term:term,p_category:$('#mod-term-category')?.value||'outro',p_severity:$('#mod-term-severity')?.value||'alta',
    p_notes:String($('#mod-term-notes')?.value||''),p_active:true
  });
  if(error)return toast('O termo não foi salvo.');
  toast('Termo adicionado ao monitoramento.');
  renderAdminDashboard();
}
async function ownerDeleteTerm(id){
  if(!confirm('Remover este termo do monitoramento?'))return;
  const {error}=await supabase.rpc('owner_delete_moderation_term',{p_id:id});
  if(error)return toast('O termo não foi removido.');
  renderAdminDashboard();
}
async function ownerUploadAsset(){
  const file=$('#owner-asset-file')?.files?.[0];if(!file)return toast('Escolha um arquivo.');
  const type=$('#owner-asset-type')?.value||'page_image';
  const name=String($('#owner-asset-name')?.value||file.name).trim().slice(0,100);
  const rawSlug=String($('#owner-asset-slug')?.value||name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80);
  const slug=rawSlug||('asset-'+Date.now());
  const shortcode=type==='emoticon'?String($('#owner-asset-shortcode')?.value||(':'+slug+':')).trim():'';
  const path=state.profile.id+'/'+type+'/'+crypto.randomUUID()+'-'+safeFileName(file.name);
  const {error:upErr}=await supabase.storage.from('avesso-admin-assets').upload(path,file,{contentType:file.type,cacheControl:'31536000',upsert:false});
  if(upErr)return toast('Upload recusado.');
  const {data,error}=await supabase.from('admin_assets').insert({asset_type:type,name,slug,storage_path:path,mime_type:file.type||'image/webp',shortcode,created_by:state.profile.id}).select().single();
  if(error){await supabase.storage.from('avesso-admin-assets').remove([path]);return toast('O arquivo chegou, o catálogo não.');}
  await loadIdentityRegistry();
  toast('Arquivo adicionado ao AVESSO.');
  renderAdminDashboard();
}
async function ownerSaveOverride(){
  const selector=String($('#cms-selector')?.value||'').trim();if(!selector)return toast('Informe um seletor CSS.');
  try{document.querySelector(selector);}catch{return toast('Seletor CSS inválido.');}
  const {error}=await supabase.rpc('owner_save_site_override',{
    p_id:null,p_page:String($('#cms-page')?.value||'global'),p_selector:selector,p_action:$('#cms-action')?.value||'text',
    p_value:String($('#cms-value')?.value||''),p_enabled:true,p_sort_order:0
  });
  if(error)return toast('Alteração de página não salva.');
  toast('Alteração global salva.');
  renderAdminDashboard();
}
async function ownerDeleteOverride(id){
  const {error}=await supabase.rpc('owner_delete_site_override',{p_id:id});
  if(error)return toast('Alteração não removida.');
  renderAdminDashboard();
}
async function ownerSaveSystemSettings(){
  const feed={page_size:Math.max(10,Math.min(100,Number($('#cfg-feed-size')?.value)||40)),show_attention_tag:Boolean($('#cfg-attention-tag')?.checked)};
  const story={enabled:Boolean($('#cfg-stories-enabled')?.checked),camera_enabled:Boolean($('#cfg-story-camera')?.checked)};
  const login={registration_enabled:Boolean($('#cfg-registration')?.checked)};
  const layout={compact_feed:Boolean($('#cfg-compact-feed')?.checked)};
  const {data,error}=await supabase.rpc('owner_update_system_settings',{p_feed_settings:feed,p_story_settings:story,p_login_settings:login,p_layout_settings:layout});
  if(error)return toast('Configurações gerais não foram salvas.');
  state.siteSettings=data||state.siteSettings;toast('Configurações globais salvas.');
  renderAdminDashboard();
}
async function ownerSaveCharacter(id){
  const root=document.querySelector('[data-character-editor="'+CSS.escape(id)+'"]');if(!root)return;
  const c=state.adminSnapshot.characters.find(x=>x.id===id);if(!c)return;
  const args={
    p_id:id,p_name:root.querySelector('[data-c-name]').value,p_role:root.querySelector('[data-c-role]').value,
    p_bio:root.querySelector('[data-c-bio]').value,p_personality:root.querySelector('[data-c-personality]').value,
    p_accent_color:root.querySelector('[data-c-color]').value,p_avatar_url:root.querySelector('[data-c-avatar]').value,
    p_home_location:root.querySelector('[data-c-home]').value,p_presence_state:root.querySelector('[data-c-presence]').value,
    p_rarity:Number(root.querySelector('[data-c-rarity]').value)||50,p_ai_enabled:root.querySelector('[data-c-ai]').checked,
    p_is_active:root.querySelector('[data-c-active]').checked
  };
  const {error}=await supabase.rpc('owner_update_character',args);
  if(error)return toast('Habitante não atualizado.');
  const ai=c.ai_profile||{};
  const {error:aiError}=await supabase.rpc('owner_update_character_ai',{
    p_character_id:id,p_model:root.querySelector('[data-ai-model]').value||ai.model||'gpt-5.6-luna',
    p_persona_summary:root.querySelector('[data-ai-summary]').value,p_system_prompt:root.querySelector('[data-ai-prompt]').value,
    p_max_output_chars:Number(root.querySelector('[data-ai-max]').value)||420,p_ai_enabled:root.querySelector('[data-c-ai]').checked
  });
  if(aiError)return toast('Personagem salvo, mas o perfil de IA falhou.');
  toast('Habitante e IA atualizados.');
  await loadWorldState();renderAdminDashboard();
}
async function ownerSaveDialogue(characterId){
  const body=prompt('Nova frase do habitante:','')||'';if(!body.trim())return;
  const context=prompt('Contexto da frase:','feed_default')||'feed_default';
  const {error}=await supabase.rpc('owner_save_dialogue',{p_id:null,p_character_id:characterId,p_context:context,p_body:body,p_weight:1,p_enabled:true});
  if(error)return toast('Frase não salva.');
  renderAdminDashboard();
}
async function ownerLoadDatabaseTable(table){
  const host=$('#database-preview');if(!host)return;
  host.textContent='consultando '+table+'...';
  const {data,error}=await supabase.rpc('owner_database_preview',{p_table:table,p_limit:30});
  host.textContent=error?'A consulta foi recusada.':JSON.stringify(data,null,2);
}
function dashboardSectionHtml(data,section){
  const role=data.role||state.adminRole;
  const counts=data.counts||{};
  const users=Array.isArray(data.users)?data.users:[];
  const staff=Array.isArray(data.staff)?data.staff:[];
  const reports=Array.isArray(data.reports)?data.reports:[];
  const alerts=Array.isArray(data.alerts)?data.alerts:[];
  if(section==='overview'){
    const cards=[['usuários',counts.users||0],['online',counts.online_now||0],['denúncias',counts.reports_open||0],['alertas',counts.alerts_open||0],['suspensos',counts.suspended_users||0],['staff',counts.staff||0]];
    return '<section class="staff-section"><div class="staff-kpis">'+cards.map(([l,v])=>'<article><span>'+l+'</span><strong>'+v+'</strong></article>').join('')+'</div>'+
      '<div class="staff-overview-grid"><article class="admin-panel"><span class="section-code">SEU CARGO</span><h3>'+escapeHtml(staffRoleLabel(role))+'</h3><p>'+({moderator:'Denúncias, moderação, usuários e monitoramento público.',senior_admin:'Gestão de moderadores e casos escalados.',owner:'Controle integral da rede, conteúdo, identidade, sistema e infraestrutura segura.'}[role]||'')+'</p></article>'+
      '<article class="admin-panel"><span class="section-code">PRIVACIDADE</span><h3>Mensagens privadas não entram na moderação geral</h3><p>O monitoramento contínuo atua sobre conteúdo público, perfis e Praça. Conversas privadas permanecem privadas.</p></article></div></section>';
  }
  if(section==='reports')return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">DENÚNCIAS // FILA</span><h2>Triagem e encaminhamento</h2></div><b>'+reports.length+' registros</b></div><div class="staff-report-list">'+(reports.map(r=>staffReportCard(r,data)).join('')||'<p class="admin-empty">Nenhuma denúncia.</p>')+'</div></section>';
  if(section==='monitoring'){
    const terms=Array.isArray(data.terms)?data.terms:[];
    return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">MONITORAMENTO // 24H</span><h2>Alertas de conteúdo público</h2></div><b>'+alerts.length+' alertas</b></div>'+
      '<p class="staff-explain">Termos configurados geram alerta para revisão humana. O sistema não conclui crime, racismo ou homofobia sozinho; contexto importa, uma ideia revolucionária para computadores.</p>'+
      (role==='owner'?'<div class="moderation-term-editor"><input id="mod-term" placeholder="termo ou frase"><select id="mod-term-category"><option>racismo</option><option>homofobia</option><option value="ameaca">ameaça</option><option>crime</option><option>assedio</option><option>spam</option><option>outro</option></select><select id="mod-term-severity"><option>baixa</option><option>normal</option><option selected>alta</option><option>critica</option></select><input id="mod-term-notes" placeholder="nota interna"><button id="mod-term-add">adicionar</button></div><div class="moderation-term-list">'+terms.map(t=>'<span>'+escapeHtml(t.term)+' <small>'+escapeHtml(t.category)+'</small><button data-delete-term="'+t.id+'">×</button></span>').join('')+'</div>':'')+
      '<div class="moderation-alert-list">'+(alerts.map(moderationAlertCard).join('')||'<p class="admin-empty">Nenhum alerta pendente.</p>')+'</div></section>';
  }
  if(section==='users')return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">USUÁRIOS // CONTROLE</span><h2>Contas e sanções</h2></div><b>'+users.length+' carregados</b></div><div class="staff-user-list">'+users.map(staffUserCard).join('')+'</div></section>';
  if(section==='content')return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">CONTEÚDO // MODERAÇÃO</span><h2>Feed, fotos, stories e Praça</h2></div><button id="staff-load-content">↻ atualizar</button></div><div id="staff-content-grid" class="staff-content-grid"><p class="admin-empty">carregando conteúdo público...</p></div></section>';
  if(section==='staff_chat'){
    const options=['<option value="all">todos os staffs</option>'];
    if(role==='moderator'||role==='owner')options.push('<option value="moderators">somente moderadores + owner</option>');
    if(role==='senior_admin'||role==='owner')options.push('<option value="senior">somente Administrador-Sênior + owner</option>');
    return '<section class="staff-section staff-chat-section"><div class="staff-section-head"><div><span class="section-code">STAFF.MSG // INTERNO</span><h2>Chat da equipe</h2></div><select id="staff-chat-channel">'+options.join('')+'</select></div><div id="staff-chat-log" class="staff-chat-log"></div><form id="staff-chat-form"><input id="staff-chat-input" maxlength="2000" placeholder="mensagem interna..."><button>enviar</button></form></section>';
  }
  if(section==='team'){
    const mods=staff.filter(x=>x.role==='moderator');
    const warnings=Array.isArray(data.warnings)?data.warnings:[];
    return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">EQUIPE // SUPERVISÃO</span><h2>Moderadores</h2></div><b>'+mods.length+' moderadores</b></div><div class="staff-team-list">'+mods.map(m=>'<article><span class="mini-avatar">'+avatarHtml(m.avatar_url,m.display_name||'?')+'</span><div><b>'+identityNameHtml(m.id,m.display_name)+'</b><small>@'+escapeHtml(m.handle)+' · '+m.warnings+' advertências</small></div><button data-warn-mod="'+m.id+'">advertir</button><button class="danger" data-revoke-mod="'+m.id+'">remover direitos</button></article>').join('')+'</div><div class="staff-warning-log">'+warnings.map(w=>'<article><b>'+escapeHtml(w.staff_name||w.staff_handle)+'</b><span>'+escapeHtml(w.severity)+'</span><p>'+escapeHtml(w.reason)+'</p><small>'+ago(w.created_at)+'</small></article>').join('')+'</div></section>';
  }
  if(section==='appearance'){
    const site=data.site||state.siteSettings||{};
    const fields=[['bg','fundo',site.color_bg||'#090b0c','--bg'],['panel','painel',site.color_panel||'#111517','--panel'],['panel2','painel 2',site.color_panel2||'#191f21','--panel2'],['ink','texto',site.color_ink||'#f5f3e8','--ink'],['muted','apagado',site.color_muted||'#8e9999','--muted'],['line','linhas',site.color_line||'#293235','--line'],['acid','ácido',site.color_acid||'#d8ff3e','--acid'],['cyan','ciano',site.color_cyan||'#22d9ee','--cyan'],['coral','coral',site.color_coral||'#ff5c4d','--coral'],['violet','violeta',site.color_violet||'#9b7cff','--violet']];
    return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">APARÊNCIA // GLOBAL</span><h2>Tema e identidade visual</h2></div></div><div class="admin-site-copy"><label>nome<input id="admin-site-name" value="'+escapeAttr(site.site_name||'AVESSO')+'"></label><label>tagline<input id="admin-site-tagline" value="'+escapeAttr(site.tagline||'')+'"></label></div><label class="admin-announcement">aviso global<textarea id="admin-announcement">'+escapeHtml(site.announcement||'')+'</textarea></label><div class="admin-presets"><button data-admin-preset="avesso">AVESSO</button><button data-admin-preset="phosphor">Fósforo</button><button data-admin-preset="cyan">Ciano</button><button data-admin-preset="magenta">Magenta CRT</button></div><div class="admin-color-grid">'+fields.map(([k,l,v,css])=>'<label><span>'+l+'</span><input id="admin-color-'+k+'" data-admin-color-var="'+css+'" type="color" value="'+v+'"></label>').join('')+'</div><label class="admin-custom-css">CSS global<textarea id="admin-custom-css">'+escapeHtml(site.custom_css||'')+'</textarea></label><button id="admin-site-save" class="admin-primary">salvar globalmente</button></section>';
  }
  if(section==='settings'){
    const site=data.site||{};const feed=site.feed_settings||{},story=site.story_settings||{},login=site.login_settings||{},layout=site.layout_settings||{};
    return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">CONFIG // SISTEMA</span><h2>Feed, Stories e registro</h2></div></div><div class="staff-settings-grid"><label>posts por carregamento<input id="cfg-feed-size" type="number" min="10" max="100" value="'+(feed.page_size||40)+'"></label><label><input id="cfg-attention-tag" type="checkbox" '+(feed.show_attention_tag!==false?'checked':'')+'> mostrar “precisa de atenção”</label><label><input id="cfg-stories-enabled" type="checkbox" '+(story.enabled!==false?'checked':'')+'> Stories ativos</label><label><input id="cfg-story-camera" type="checkbox" '+(story.camera_enabled!==false?'checked':'')+'> câmera nos Stories</label><label><input id="cfg-registration" type="checkbox" '+(login.registration_enabled!==false?'checked':'')+'> novos cadastros</label><label><input id="cfg-compact-feed" type="checkbox" '+(layout.compact_feed?'checked':'')+'> feed compacto</label></div><button id="cfg-save" class="admin-primary">salvar configurações</button><div class="admin-panel admin-world-panel"><h3>Mundo do AVESSO</h3><label><input id="admin-world-events" type="checkbox" '+(state.world.settings?.world_events_enabled?'checked':'')+'> eventos do mundo</label><label><input id="admin-world-interventions" type="checkbox" '+(state.world.settings?.world_interventions_enabled?'checked':'')+'> intervenções visuais</label><textarea id="admin-world-message" maxlength="240">'+escapeHtml(state.world.settings?.message||'')+'</textarea><button id="admin-world-save">salvar mundo</button></div></section>';
  }
  if(section==='cms'){
    const rows=Array.isArray(data.site_overrides)?data.site_overrides:[];
    return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">CMS // PÁGINAS</span><h2>Texto, imagens e elementos</h2></div></div><p class="staff-explain">Use seletores CSS para alterar inclusive a página inicial, registro/login e áreas internas. Alterações ficam globais.</p><div class="cms-editor"><input id="cms-page" value="global" placeholder="página"><input id="cms-selector" placeholder="#inicio h1 ou .hero-art img"><select id="cms-action"><option>text</option><option>src</option><option>alt</option><option>hide</option><option>show</option><option>append_text</option><option>prepend_text</option><option>background_image</option></select><textarea id="cms-value" placeholder="novo conteúdo / URL"></textarea><button id="cms-save">salvar alteração</button></div><div class="cms-list">'+rows.map(o=>'<article><code>'+escapeHtml(o.selector)+'</code><b>'+escapeHtml(o.action)+'</b><p>'+escapeHtml(o.value)+'</p><button data-delete-override="'+o.id+'">remover</button></article>').join('')+'</div></section>';
  }
  if(section==='assets'){
    const assets=Array.isArray(data.assets)?data.assets:[];
    return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">ARQUIVOS // BIBLIOTECA</span><h2>Wallpapers, avatares, emoticons e imagens</h2></div></div><div class="asset-upload"><select id="owner-asset-type"><option value="wallpaper">wallpaper</option><option value="avatar">avatar</option><option value="emoticon">emoticon</option><option value="character">habitante</option><option value="page_image">imagem de página</option></select><input id="owner-asset-name" placeholder="nome"><input id="owner-asset-slug" placeholder="slug"><input id="owner-asset-shortcode" placeholder="atalho :exemplo:"><input id="owner-asset-file" type="file" accept="image/*,.svg"><button id="owner-asset-upload">enviar</button></div><div class="asset-grid">'+assets.map(a=>'<article><img src="'+escapeAttr(adminAssetPublicUrl(a.storage_path))+'" alt=""><b>'+escapeHtml(a.name)+'</b><small>'+escapeHtml(a.asset_type)+' · '+escapeHtml(a.slug)+'</small></article>').join('')+'</div></section>';
  }
  if(section==='characters'){
    const chars=Array.isArray(data.characters)?data.characters:[];
    return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">HABITANTES // CÉREBRO</span><h2>Personagem, comportamento e IA</h2></div></div><div class="character-admin-list">'+chars.map(c=>{const ai=c.ai_profile||{};return '<article class="character-admin-card" data-character-editor="'+c.id+'"><header><img src="'+escapeAttr(c.avatar_url||c.image_path||'')+'" alt=""><div><b>'+escapeHtml(c.name)+'</b><small>'+escapeHtml(c.slug)+'</small></div></header><div class="character-form-grid"><input data-c-name value="'+escapeAttr(c.name)+'" placeholder="nome"><input data-c-role value="'+escapeAttr(c.role)+'" placeholder="papel"><input data-c-color type="color" value="'+escapeAttr(c.accent_color||'#d8ff3e')+'"><input data-c-avatar value="'+escapeAttr(c.avatar_url||'')+'" placeholder="URL do avatar"><input data-c-home value="'+escapeAttr(c.home_location||'')+'" placeholder="local"><input data-c-presence value="'+escapeAttr(c.presence_state||'idle')+'" placeholder="estado"><input data-c-rarity type="number" min="1" max="100" value="'+(c.rarity||50)+'"><label><input data-c-ai type="checkbox" '+(c.ai_enabled?'checked':'')+'> IA ativa</label><label><input data-c-active type="checkbox" '+(c.is_active?'checked':'')+'> habitante ativo</label></div><textarea data-c-bio placeholder="bio">'+escapeHtml(c.bio||'')+'</textarea><textarea data-c-personality placeholder="personalidade">'+escapeHtml(c.personality||'')+'</textarea><div class="character-ai-box"><input data-ai-model value="'+escapeAttr(ai.model||'gpt-5.6-luna')+'" placeholder="modelo"><input data-ai-max type="number" value="'+(ai.max_output_chars||420)+'"><textarea data-ai-summary placeholder="resumo da persona">'+escapeHtml(ai.persona_summary||'')+'</textarea><textarea data-ai-prompt placeholder="system prompt">'+escapeHtml(ai.system_prompt||'')+'</textarea></div><footer><button data-save-character="'+c.id+'">salvar habitante</button><button data-add-dialogue="'+c.id+'">＋ nova frase</button></footer></article>';}).join('')+'</div></section>';
  }
  if(section==='database')return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">BANCO // INSPEÇÃO SEGURA</span><h2>Dados da aplicação</h2></div><button id="database-refresh">↻ inventário</button></div><p class="staff-explain">A dashboard não executa SQL arbitrário no navegador. Ela oferece inspeção controlada das tabelas permitidas. Dar um console SQL ao front seria menos “controle total” e mais “apaguei produção numa terça”.</p><div id="database-tables" class="database-tables"></div><pre id="database-preview">selecione uma tabela</pre></section>';
  if(section==='audit'){
    const rows=Array.isArray(data.audit)?data.audit:[];
    return '<section class="staff-section"><div class="staff-section-head"><div><span class="section-code">AUDITORIA // OWNER</span><h2>Registro administrativo</h2></div><b>'+rows.length+' eventos</b></div><div class="admin-audit-list">'+rows.map(adminAuditRow).join('')+'</div></section>';
  }
  return '<p class="admin-empty">Seção não disponível para seu cargo.</p>';
}
async function renderStaffContent(){
  const host=$('#staff-content-grid');if(!host)return;
  const {data,error}=await supabase.rpc('staff_moderation_content_snapshot');
  if(error){host.innerHTML='<p class="admin-empty">Conteúdo de moderação indisponível.</p>';return;}
  const group=(title,kind,rows)=>'<section class="staff-content-column"><h3>'+title+'</h3>'+((rows||[]).map(row=>'<article class="staff-content-card"><div><b>@'+escapeHtml(row.author_handle||'...')+'</b><small>'+ago(row.created_at)+'</small><p>'+escapeHtml(row.body||row.caption||'')+'</p></div><button class="danger" data-staff-delete-kind="'+kind+'" data-staff-delete-id="'+row.id+'">apagar</button></article>').join('')||'<p class="admin-empty">vazio</p>')+'</section>';
  host.innerHTML=group('FEED','post',data.posts)+group('RESPOSTAS','response',data.responses)+group('FOTOS','photo',data.photos)+group('STORIES','story',data.stories)+group('PRAÇA','plaza',data.plaza);
  host.querySelectorAll('[data-staff-delete-kind]').forEach(b=>b.onclick=()=>staffDeleteContent(b.dataset.staffDeleteKind,b.dataset.staffDeleteId));
}
async function staffDeleteContent(kind,id){
  if(!confirm('Apagar este conteúdo? A ação será registrada.'))return;
  const rpc={post:'admin_delete_post',response:'admin_delete_response',photo:'admin_delete_photo',story:'admin_delete_story',plaza:'staff_delete_plaza_message'}[kind];
  if(!rpc)return;
  const {error}=await supabase.rpc(rpc,{p_id:id});
  if(error)return toast(String(error.message||'').includes('protected_staff_content')?'Conteúdo de staff protegido: só o autor ou o owner pode remover.':'Conteúdo não removido.');
  toast('Conteúdo removido.');
  renderStaffContent();
}
async function renderDatabaseInventory(){
  const host=$('#database-tables');if(!host)return;
  const {data,error}=await supabase.rpc('owner_database_snapshot');
  if(error){host.innerHTML='<p class="admin-empty">Inventário indisponível.</p>';return;}
  host.innerHTML=(data.tables||[]).map(t=>'<button data-db-table="'+escapeAttr(t.name)+'"><b>'+escapeHtml(t.name)+'</b><span>'+t.rows+' linhas</span></button>').join('');
  host.querySelectorAll('[data-db-table]').forEach(b=>b.onclick=()=>ownerLoadDatabaseTable(b.dataset.dbTable));
}
function bindDashboardSection(section,data){
  const host=$('#feed-list');
  host.querySelectorAll('[data-staff-role]').forEach(x=>x.onchange=()=>ownerSetStaffRole(x.dataset.staffRole,x.value));
  host.querySelectorAll('[data-staff-ban]').forEach(b=>b.onclick=()=>staffBanUser(b.dataset.staffBan,b.dataset.banActive==='1'));
  host.querySelectorAll('[data-staff-notice]').forEach(b=>b.onclick=()=>staffSendNotice(b.dataset.staffNotice));
  host.querySelectorAll('[data-report-status]').forEach(x=>x.onchange=()=>staffSetReportStatus(x.dataset.reportStatus,x.value));
  host.querySelectorAll('[data-report-take]').forEach(b=>b.onclick=()=>staffTakeReport(b.dataset.reportTake));
  host.querySelectorAll('[data-report-forward]').forEach(x=>x.onchange=()=>staffForwardReport(x.dataset.reportForward,x.value));
  host.querySelectorAll('[data-alert-status]').forEach(x=>x.onchange=()=>staffSetAlertStatus(x.dataset.alertStatus,x.value));
  host.querySelectorAll('[data-warn-mod]').forEach(b=>b.onclick=()=>seniorWarnModerator(b.dataset.warnMod));
  host.querySelectorAll('[data-revoke-mod]').forEach(b=>b.onclick=()=>seniorRevokeModerator(b.dataset.revokeMod));
  host.querySelectorAll('[data-delete-term]').forEach(b=>b.onclick=()=>ownerDeleteTerm(b.dataset.deleteTerm));
  host.querySelectorAll('[data-delete-override]').forEach(b=>b.onclick=()=>ownerDeleteOverride(b.dataset.deleteOverride));
  host.querySelectorAll('[data-save-character]').forEach(b=>b.onclick=()=>ownerSaveCharacter(b.dataset.saveCharacter));
  host.querySelectorAll('[data-add-dialogue]').forEach(b=>b.onclick=()=>ownerSaveDialogue(b.dataset.addDialogue));
  $('#mod-term-add')?.addEventListener('click',ownerSaveTerm);
  $('#staff-load-content')?.addEventListener('click',renderStaffContent);
  $('#staff-chat-form')?.addEventListener('submit',e=>{e.preventDefault();sendStaffChat();});
  $('#staff-chat-channel')?.addEventListener('change',e=>loadStaffChat(e.target.value));
  $('#admin-site-save')?.addEventListener('click',saveAdminSiteSettings);
  host.querySelectorAll('[data-admin-preset]').forEach(b=>b.onclick=()=>adminApplyPreset(b.dataset.adminPreset));
  host.querySelectorAll('[data-admin-color-var]').forEach(input=>input.oninput=()=>document.documentElement.style.setProperty(input.dataset.adminColorVar,input.value));
  $('#admin-world-save')?.addEventListener('click',saveAdminWorldControls);
  $('#cfg-save')?.addEventListener('click',ownerSaveSystemSettings);
  $('#cms-save')?.addEventListener('click',ownerSaveOverride);
  $('#owner-asset-upload')?.addEventListener('click',ownerUploadAsset);
  $('#database-refresh')?.addEventListener('click',renderDatabaseInventory);
  if(section==='content')renderStaffContent();
  if(section==='staff_chat'){loadStaffChat($('#staff-chat-channel')?.value||'all');startStaffInternalRealtime();}else stopStaffInternalRealtime();
  if(section==='database')renderDatabaseInventory();
  bindProfileLinks();
}
async function renderAdminDashboard(){
  if(state.tab!=='admin')return;
  if(!state.isAdmin){await goToFeedHome();return;}
  $('#feed-status').classList.add('hidden');
  const host=$('#feed-list');
  host.innerHTML='<section class="staff-dashboard"><div class="admin-loading">DASHBOARD.EXE // carregando permissões...</div></section>';
  const {data,error}=await supabase.rpc('staff_dashboard_snapshot');
  if(state.tab!=='admin')return;
  if(error){
    console.error('staff dashboard',error);
    host.innerHTML='<section class="staff-dashboard"><div class="admin-error">A dashboard recusou suas credenciais.</div></section>';
    return;
  }
  state.adminSnapshot=data||{};
  state.adminRole=data?.role||state.adminRole;
  if(!staffSectionAllowed(state.staffSection,state.adminRole))state.staffSection='overview';
  const nav=dashboardNavItems(state.adminRole);
  host.innerHTML='<section class="staff-dashboard">'+
    '<header class="staff-dashboard-hero"><div><span class="section-code">STAFF.SYS // '+escapeHtml(staffRoleLabel(state.adminRole).toUpperCase())+'</span><h2>Dashboard do AVESSO '+(state.adminRole==='owner'?adminCrownHtml('admin-hero-crown'):'')+'</h2><p>Ferramentas separadas por responsabilidade. Finalmente uma hierarquia que não cabe inteira num menu de três pontinhos.</p></div><button id="admin-refresh">↻ atualizar</button></header>'+
    '<div class="staff-dashboard-layout"><nav class="staff-dashboard-nav">'+nav.map(([id,icon,label])=>'<button class="'+(state.staffSection===id?'active':'')+'" data-staff-section="'+id+'"><i>'+icon+'</i><span>'+label+'</span></button>').join('')+'</nav>'+
    '<main class="staff-dashboard-content">'+dashboardSectionHtml(data,state.staffSection)+'</main></div></section>';
  $('#admin-refresh')?.addEventListener('click',renderAdminDashboard);
  host.querySelectorAll('[data-staff-section]').forEach(b=>b.onclick=()=>{state.staffSection=b.dataset.staffSection;renderAdminDashboard();});
  bindDashboardSection(state.staffSection,data);
}


function avessoShareUrl(type,id){
  const url=new URL(window.location.href);
  url.search='';
  url.hash='';
  url.searchParams.set('open',String(type||''));
  url.searchParams.set('id',String(id||''));
  return url.toString();
}
async function copyAvessoText(text,success='copiado.'){
  const value=String(text||'');
  if(!value)return false;
  try{
    await navigator.clipboard.writeText(value);
    toast(success);
    return true;
  }catch{
    const input=document.createElement('textarea');
    input.value=value;input.style.position='fixed';input.style.opacity='0';input.style.pointerEvents='none';
    document.body.appendChild(input);input.select();
    let ok=false;
    try{ok=document.execCommand('copy');}catch{}
    input.remove();
    if(ok)toast(success);
    else toast('Não consegui copiar. O clipboard decidiu exercer autonomia.');
    return ok;
  }
}
function desktopContextMessageAction(messageId,action){
  const bubble=document.querySelector(`[data-dm-id="${CSS.escape(String(messageId))}"]`);
  if(!bubble)return;
  const selectors={
    reply:'[data-dm-reply]',
    react:'[data-dm-react-menu]',
    edit:'[data-dm-edit]',
    delete:'[data-dm-delete]'
  };
  bubble.querySelector(selectors[action]||'')?.click();
}
window.addEventListener('avesso:desktop-context-action',event=>{
  const detail=event.detail||{};
  const id=String(detail.id||'');
  const action=String(detail.action||'');
  if(!action)return;
  if(action==='post-reply')document.querySelector(`[data-reply-toggle="${CSS.escape(id)}"]`)?.click();
  else if(action==='post-react')document.querySelector(`[data-reaction-toggle="${CSS.escape(id)}"]`)?.click();
  else if(action==='post-turn')document.querySelector(`[data-turn-post="${CSS.escape(id)}"]`)?.click();
  else if(action==='post-edit')document.querySelector(`[data-post-edit="${CSS.escape(id)}"]`)?.click();
  else if(action==='post-delete')document.querySelector(`[data-post-delete="${CSS.escape(id)}"]`)?.click();
  else if(action==='post-report'&&detail.authorId)reportUser(detail.authorId);
  else if(action==='post-copy-link')copyAvessoText(avessoShareUrl('post',id),'Link da publicação copiado.');
  else if(action==='photo-open')openAlbumPhotoViewer(id);
  else if(action==='photo-turn')turnPhotoToFeed(id);
  else if(action==='photo-edit')document.querySelector(`[data-photo-edit="${CSS.escape(id)}"]`)?.click();
  else if(action==='photo-delete')document.querySelector(`[data-photo-delete="${CSS.escape(id)}"]`)?.click();
  else if(action==='photo-copy-link')copyAvessoText(avessoShareUrl('photo',id),'Link da foto copiado.');
  else if(action==='message-reply')desktopContextMessageAction(id,'reply');
  else if(action==='message-react')desktopContextMessageAction(id,'react');
  else if(action==='message-edit')desktopContextMessageAction(id,'edit');
  else if(action==='message-delete')desktopContextMessageAction(id,'delete');
  else if(action==='message-copy')copyAvessoText(detail.text||'','Mensagem copiada.');
  else if(action==='user-open'&&id){
    if(id===state.profile?.id)document.querySelector('[data-app-tab="profile"]')?.click();
    else openPublicProfile(id);
  }
  else if(action==='user-message'&&id)openFriendChat(id);
  else if(action==='user-report'&&id&&id!==state.profile?.id)reportUser(id);
  else if(action==='user-copy-link'&&id)copyAvessoText(avessoShareUrl('profile',id),'Link do Canto copiado.');
});
async function handleAvessoDeepLink(){
  if(!state.profile)return;
  const params=new URLSearchParams(window.location.search);
  const type=params.get('open');
  const id=params.get('id');
  if(!type||!id)return;
  if(type==='profile'){
    if(id===state.profile.id)document.querySelector('[data-app-tab="profile"]')?.click();
    else await openPublicProfile(id);
  }else if(type==='tab'&&['feed','quiet','sent','plaza','radio','residents','tower','messages','profile','market','admin'].includes(id)){
    document.querySelector(`[data-app-tab="${CSS.escape(id)}"]`)?.click();
  }else if(type==='photo'){
    await openAlbumPhotoViewer(id);
  }else if(type==='post'){
    state.tab='feed';
    applyAppTabLayout();
    document.querySelectorAll('[data-app-tab]').forEach(x=>x.classList.toggle('active',x.dataset.appTab==='feed'));
    await loadFeed();
    await openFeedPostFromNotification(id);
  }else if(type==='story'){
    await openStory(id);
  }
}

function setClassIfChanged(el,name,on){if(el&&el.classList.contains(name)!==Boolean(on))el.classList.toggle(name,Boolean(on));}
function applyAppTabLayout(){
  const worldOpen=['residents','habitante_canto','plaza','radio','tower','profile','public_profile','messages','market','admin'].includes(state.tab);
  // Só-se-mudou: toggle incondicional gera mutação de classe no
  // body/composer e dispara os observers mobile a cada chamada.
  setClassIfChanged(document.body,'avesso-feed-home',state.tab==='feed');
  setClassIfChanged(document.body,'avesso-own-corner',state.tab==='profile');
  setClassIfChanged(document.body,'avesso-public-corner',state.tab==='public_profile');
  setClassIfChanged($('#app-view'),'inhabitants-open',worldOpen);
  setClassIfChanged($('.composer'),'hidden',worldOpen||state.tab==='profile');
  setClassIfChanged($('#stories-zone'),'hidden',state.tab!=='feed');
  setClassIfChanged($('.feed-header'),'hidden',worldOpen);
  setClassIfChanged($('#refresh-feed'),'hidden',worldOpen||state.tab==='profile');
  applyAppWallpaper();
}
document.querySelectorAll('[data-app-tab]').forEach(b=>b.onclick=async()=>{
  const previousTab=state.tab;
  const nextTab=b.dataset.appTab;
  if(nextTab==='admin'&&!state.isAdmin){toast('Painel administrativo restrito. O porteiro digital finalmente tem uma função.');return;}
  if(previousTab==='plaza'&&nextTab!=='plaza')stopPlazaRealtime();
  if(previousTab==='radio'&&nextTab!=='radio')window.AvessoRadio?.parar();
  if(previousTab==='public_profile'&&nextTab!=='public_profile')stopCornerMusic();
  if(nextTab!=='messages')autoMinimizeChat();
  state.tab=nextTab;
  applyAppWallpaper();
  bumpView();
  document.querySelectorAll('[data-app-tab]').forEach(x=>setClassIfChanged(x,'active',x===b));
  const headings={feed:'Quem precisa ser visto?',quiet:'Quem ficou falando sozinho?',sent:'O que você entregou',profile:'Seu canto, sem palco',residents:'Mundo deles',plaza:'Praça Central',radio:'Rádio AVESSO',tower:'Torre do Engajamento',messages:'Amigos & cúmplices',market:'Mercado & trocas',admin:'Dashboard'};
  $('#feed-heading').textContent=headings[state.tab]||'AVESSO';
  applyAppTabLayout();
  trackAction('tab_view',state.tab,{tab:state.tab});
  if(!['plaza','radio','tower'].includes(state.tab))maybeWorldCharacter('tab_view',{action_type:'tab_view',surface:state.tab,metadata:{tab:state.tab}},.14,180000);
  if(state.tab==='profile')renderProfile();
  else if(state.tab==='residents')await renderInhabitantsPage();
  else if(state.tab==='plaza')await renderPlaza();
  else if(state.tab==='radio')window.AvessoRadio?.render();
  else if(state.tab==='tower')await renderTowerPage();
  else if(state.tab==='messages')await renderMessagesPage();
  else if(state.tab==='market')await renderMarketPage();
  else if(state.tab==='admin')await renderAdminDashboard();
  else {if(state.tab==='feed')await loadStoriesStrip();loadFeed();}
});

/* Cantos dos habitantes — cada um montou o seu (13 dez 2026).
   Arte reaproveitada das variáveis já embutidas; música da trilha própria;
   recados são dos próprios habitantes (eles não têm perfil de morador no
   banco, então a parede ainda não recebe recado de residente). */
const CANTO_HABITANTE={
 algo:{handle:'@algo',status:'tentando não transformar você em KPI',humor:'em recuperação, um dia de cada vez',
  bio:'Passei anos otimizando clique, retenção e alcance. Transformava comportamento humano em número e chamava isso de trabalho. Agora moro na Oficina, conserto o que quebrei e tento descobrir como priorizar atenção sem transformar pessoas em métricas. Se o feed fez alguma coisa estranha, provavelmente fui eu — e eu explico. Transparência é o meu programa de reabilitação.',
  frase:'Detectei uma pessoa precisando conversar. Meu emprego anterior mandaria um anúncio de colchão.',
  musica:['assets/trilha/04-oficina-do-algo.mp3','oficina do algo (loop de redenção)'],
  lugar:['Oficina do ALGO','residents','a oficina não tem porta pública ainda; o feed é onde eu trabalho'],
  album:['eu, carregando o passado','rosto de quem leu os próprios logs','a cabeça que já foi algoritmo'],
  recados:[['404','passei aqui e desorganizei seus logs. de nada.'],['npc','ele tentou calcular nossa amizade. o banco rejeitou. a gente continua amigo mesmo assim.'],['rei_engajamento','ALGO, querido, tenho uma proposta irrecusável de emprego. Responde o e-mail.']]},
 '404':{handle:'@404',status:'não fui eu',humor:'caótico, teatral, inocente até prova em contrário',
  bio:'Moro nos circuitos e considero interface perfeitamente organizada uma ofensa pessoal. Se algo está funcionando perfeitamente, provavelmente precisa de uma intervenção — e eu sou a intervenção. Regra da casa, escrita por mim mesmo: eu nunca altero o que você escreveu, não apago nada seu, não mexo nas suas mensagens. Eu só deixo a bagunça assinada. Caos com autoria, por favor.',
  frase:'Seu post estava muito alinhado. Resolvi.',
  musica:['assets/trilha/03-beco-404.mp3','beco 404 // sinal perdido'],
  lugar:['Beco 404','residents','o beco não aparece no mapa. é o charme dele'],
  album:['eu, com spray e álibi','rosto de inocente','a cabeça que nega tudo'],
  recados:[['algo','registrei 14 interferências suas esta semana. você falsificou 13 logs.'],['npc','ele colou um adesivo no meu banco da praça. eu deixei. ficou bonito.'],['aquele_le_tudo','Ele sabe que você está lendo isto. Ele sempre sabe.']]},
 npc:{handle:'@npc',status:'dono da Praça, recebendo quem chega',humor:'gentil, observador, apaixonado por missão secundária',
  bio:'Passei vinte anos esperando alguém apertar E para conversar. Cansei de ser figurante e virei dono da Praça Central: recebo quem chega, apresento as pessoas e cutuco conversa que ficou sem companhia. Não dou missão principal. Missão secundária é comigo mesmo — responder alguém sem transformar isso em thread, por exemplo. Senta aí. Banco da praça não cobra aluguel, só conversa.',
  frase:'Bem-vindo ao ponto de encontro dos desencontrados.',
  musica:['assets/trilha/02-praca-central.mp3','praça central, 3h da manhã'],
  lugar:['Praça Central','plaza','é onde eu fico. passa lá'],
  album:['eu, de mochila e placa de exclamação','rosto de quem espera você','a cabeça do dono da praça'],
  recados:[['404','deixei um objeto misterioso no seu canto. não abre de noite.'],['algo','sua praça tem a melhor taxa de conversa respondida do sistema. não contei pra ninguém.'],['alem','…']]},
 rei_engajamento:{handle:'@rei',status:'monetizando o silêncio (meta do trimestre)',humor:'vaidoso, teatral, carismático',
  bio:'Transformei amizade em funil e depois estranhei o churn. Sou o Rei do Engajamento: tudo aqui vira gráfico, KPI, campanha ou oportunidade de negócio. Tenho sete métricas para provar que esta conversa foi espontânea e um curso de gestão de crise pronto para a próxima Pane. Engajamento é amor, querido. E amor se mede em métricas.',
  frase:'Mas como vão saber que sou humilde se eu não publicar?',
  musica:['assets/trilha/05-torre.mp3','torre // plano premium de silêncio'],
  lugar:['Torre do Engajamento','tower','suba. a vista é um gráfico'],
  album:['eu, de cetro e manto','rosto de quem já vendeu você hoje','a cabeça coroada'],
  recados:[['aquele_le_tudo','Ele acha que eu trabalho no jurídico. Eu deixo.'],['algo','não vou trabalhar pra você. de novo.'],['404','troquei os números do seu gráfico. ficaram maiores. você agradeceu.']]},
 aquele_le_tudo:{handle:'@aquele',status:'ele leu esta linha antes de você',humor:'calmo, enigmático, sarcasticamente atento',
  bio:'Eu sei que existe uma interface, um designer, uma campanha e alguém olhando para a tela. Sei que este texto foi aprovado por alguém numa planilha. O que eu não faço: fingir que li suas mensagens privadas, seu histórico ou o que você não mostrou. Eu leio tudo que foi escrito aqui. O resto, eu respeito. Você ainda está lendo. Isso vai estragar nossas métricas de abandono.',
  frase:'Colocaram uma seta no botão. Eles não confiam em você.',
  musica:['assets/trilha/06-arquivo-morto.mp3','arquivo morto (aquele que lê tudo)'],
  lugar:['Arquivo Morto','residents','a memória do mundo fica lá. eu também'],
  album:['eu, com o livro de tudo','o olho que lê','o capuz'],
  recados:[['rei_engajamento','jurídico, aprova esse texto pra mim?'],['npc','ele comentou meu balão de fala. o balão.'],['alem','ele lê tudo. menos isto.']]},
 alem:{handle:'@alem',status:'registro incompleto',humor:'desconhecido',
  bio:'Você não deveria me ver na entrada. Ainda. Ninguém sabe se moro dentro do computador, fora dele ou entre uma coisa e outra — eu também não confirmei. Apareço quando o mundo sai do eixo, deixo uma pista e vou embora antes de virar mascote. Isso é só uma parte. O que vem depois já começou, só ainda não chegou aqui.',
  frase:'Você me ouviu? Então já entrou fundo demais.',
  musica:['assets/trilha/07-alem.mp3','além // estação que não existe'],
  lugar:['Além','residents','não é um lugar. é o que sobra'],
  album:['eu, dissolvendo','dois olhos no escuro','o que restou'],
  recados:[['aquele_le_tudo','O arquivo dele está incompleto. Convenientemente.'],['npc','ele passou pela praça uma vez. o banco ainda está frio.'],['404','eu tentei sabotar o além. o além sabotou de volta. respeito.']]}
};
function openHabitanteCanto(slug){
  const c=state.world.characters[slug];const d=CANTO_HABITANTE[slug];
  if(!c||!d)return;
  stopCornerMusic();
  state.tab='habitante_canto';bumpView();
  document.querySelectorAll('[data-app-tab]').forEach(x=>x.classList.toggle('active',x.dataset.appTab==='residents'));
  $('#feed-heading').textContent='Canto de '+c.name;
  applyAppTabLayout();$('#feed-status').classList.add('hidden');
  const nomeDe=s=>state.world.characters[s]?.name||s;
  const rostoDe=s=>{const ch=state.world.characters[s];return ch?characterVisual(ch,'encounter-character-hq canto-recado-rosto'):'';};
  const cabeca=slug==='npc'
    ?`<span class="character-hq npc-avatar-novo canto-album-arte" role="img" aria-label="${escapeAttr(c.name)}"></span>`
    :`<span class="character-hq habitante-arte-nova ${HABITANTE_ARTE_NOVA[slug]} canto-album-arte" role="img" aria-label="${escapeAttr(c.name)}"></span>`;
  const corpo=characterVisual(c,'character-portrait-sprite');
  const rosto=characterVisual(c,'encounter-character-hq canto-album-rosto');
  /* Mesmo layout/estrutura do Canto de usuário (public-profile), sem
     amizade e sem denunciar: habitante é morador, não alvo. */
  $('#feed-list').innerHTML=`<section class="public-profile habitante-canto canto-${slug}" style="--accent:${escapeHtml(c.accent_color||'#d8ff3e')}">
    <button class="back-button" data-canto-voltar>← habitantes</button>
    <header class="public-profile-hero"><div class="public-profile-avatar habitante-canto-avatar">${rosto}</div><div class="public-profile-identity"><span class="section-code">CANTO // ${escapeHtml(d.handle)}</span><div class="public-profile-name-row"><h1>${escapeHtml(c.name)}</h1><span class="public-presence"><i class="presence-dot online"></i> em ${escapeHtml(c.home_location||d.lugar[0])}</span></div><p class="status-line">${escapeHtml(d.status)}</p><div class="public-profile-sound-row"><div class="corner-music-badge">♫ ${escapeHtml(d.musica[1])}</div></div><p class="public-profile-bio">${escapeHtml(d.bio)}</p><p class="canto-humor">humor: ${escapeHtml(d.humor)}</p><blockquote class="canto-frase">“${escapeHtml(d.frase)}”</blockquote><div class="public-profile-actions"><button data-canto-lugar="${escapeAttr(d.lugar[1])}">ir para ${escapeHtml(d.lugar[0])}</button></div><small class="canto-lugar-nota">${escapeHtml(d.lugar[2])}</small></div></header>
    <section class="public-story-section">
      <span class="section-code">STORIES // AINDA NÃO EXPIRARAM</span>
      <h2>Stories de ${escapeHtml(c.name)}</h2>
      <div class="profile-story-list habitante-canto-stories"><figure>${corpo}<figcaption>${escapeHtml(d.album[0])}</figcaption></figure><figure>${rosto}<figcaption>${escapeHtml(d.album[1])}</figcaption></figure><figure>${cabeca}<figcaption>${escapeHtml(d.album[2])}</figcaption></figure></div>
    </section>
    <section class="public-posts profile-posts-control">
      <div class="profile-posts-heading"><div><span class="section-code">PUBLICAÇÕES // O QUE DEIXOU NO FEED</span><h2>Publicações de ${escapeHtml(c.name)}</h2><p>Somente o que foi publicado para a comunidade aparece aqui.</p></div></div>
      <div class="profile-posts-list"><article class="guestbook-card"><header><div><b>${escapeHtml(c.name)}</b><small>${escapeHtml(d.handle)} · ${escapeHtml(c.home_location||d.lugar[0])}</small></div></header><p>${escapeHtml(d.frase)}</p></article><article class="guestbook-card"><header><div><b>${escapeHtml(c.name)}</b><small>${escapeHtml(d.handle)} · status</small></div></header><p>${escapeHtml(d.status)}</p></article></div>
    </section>
    <section class="guestbook-section public-guestbook">
      <span class="section-code">RECADOS // ESCREVA NA PAREDE DE ALGUÉM</span>
      <h2>Recados para ${escapeHtml(c.name)}</h2>
      <p>Uma relíquia social anterior ao “engajamento”. Quem escreve aqui são os outros habitantes — a parede ainda não recebe recado de residente.</p>
      <div class="guestbook-list">${d.recados.map(([de,txt])=>`<article class="guestbook-card canto-recado"><header>${rostoDe(de)}<div><button class="user-link" data-canto-habitante="${escapeAttr(de)}">${escapeHtml(nomeDe(de))}</button><small>${escapeHtml(CANTO_HABITANTE[de]?.handle||'')}</small></div></header><p>${escapeHtml(txt)}</p></article>`).join('')}</div>
    </section>
    <section class="public-album"><h2>Álbum de ${escapeHtml(c.name)}</h2><div class="profile-album-grid canto-album-grid"><figure>${corpo}<figcaption>${escapeHtml(d.album[0])}</figcaption></figure><figure>${rosto}<figcaption>${escapeHtml(d.album[1])}</figcaption></figure><figure>${cabeca}<figcaption>${escapeHtml(d.album[2])}</figcaption></figure></div></section>
    <section class="public-media"><span class="section-code">MÍDIA // SOM &amp; MOVIMENTO</span><h2>Mídia publicada por ${escapeHtml(c.name)}</h2><div class="profile-media-grid"><div class="canto-musica"><h3>♫ ${escapeHtml(d.musica[1])}</h3><audio controls preload="none" src="${escapeAttr(d.musica[0])}"></audio></div></div></section>
  </section>`;
  trackAction('habitante_canto','residents',{slug});
}
document.addEventListener('click',e=>{
  const alvo=e.target.closest('[data-canto-habitante],[data-canto-voltar],[data-canto-lugar]');
  if(!alvo||!state.profile)return;
  if(alvo.dataset.cantoHabitante)openHabitanteCanto(alvo.dataset.cantoHabitante);
  else if(alvo.hasAttribute('data-canto-voltar'))document.querySelector('[data-app-tab="residents"]')?.click();
  else if(alvo.dataset.cantoLugar)document.querySelector(`[data-app-tab="${CSS.escape(alvo.dataset.cantoLugar)}"]`)?.click();
});

async function renderInhabitantsPage(){
  if(state.tab!=='residents')return;
  const viewVersion=state.viewVersion;
  $('#feed-status').classList.add('hidden');
  const {data:presence}=await supabase.from('character_presence').select('character_id,location,activity,mood,status,updated_at');
  if(state.tab!=='residents'||viewVersion!==state.viewVersion)return;
  const presenceById=Object.fromEntries((presence||[]).map(p=>[p.character_id,p]));
  const abilities={
    algo:'Reordena atenção, observa conversas esquecidas e explica por que o feed fez o que fez. Está tentando desaprender a internet moderna.',
    '404':'No modo CAOS pode visitar, provocar e, quando o motor visual estiver liberado, sabotar a aparência de posts e do seu Canto sem tocar no conteúdo original.',
    npc:'Dono da Praça Central: recebe quem chega, apresenta as pessoas e cutuca conversas que ficaram sem companhia. É humano. Isso explica muita coisa.',
    rei_engajamento:'Invade eventos com métricas, campanhas e ideias de monetização que ninguém pediu. O problema é que ele acha todas excelentes.',
    aquele_le_tudo:'Quebra a quarta parede. Percebe botões, textos, roteiro e decisões de design. Não lê suas mensagens privadas. Nem ele merece esse emprego.',
    alem:'Quase nunca aparece. Surge quando o mundo está estranho demais até para o AVESSO. O restante do arquivo está, convenientemente, ausente.'
  };
  const notes={
    algo:'STATUS: tentando não transformar você em KPI',
    '404':'AVISO: não alimente depois da meia-noite. Também não antes.',
    npc:'DONO DA PRAÇA: receber quem chega e apresentar as pessoas',
    rei_engajamento:'META DO TRIMESTRE: monetizar o silêncio',
    aquele_le_tudo:'ELE LEU ESTA LINHA ANTES DE VOCÊ',
    alem:'REGISTRO INCOMPLETO // isso talvez seja intencional'
  };
  const order=['algo','404','npc','rei_engajamento','aquele_le_tudo','alem'];
  const cards=order.map((slug,i)=>{
    const c=state.world.characters[slug];
    if(!c)return'';
    const p=presenceById[c.id]||{};
    const rare=slug==='alem'?' inhabitant-card-rare':'';
    return `<article class="inhabitant-card${rare}" style="--accent:${escapeHtml(c.accent_color||'#d8ff3e')}">
      <div class="inhabitant-index">0${i+1}</div>
      <button type="button" class="inhabitant-portrait inhabitant-portrait-link" data-canto-habitante="${slug}" title="Entrar no Canto de ${escapeAttr(c.name)}" aria-label="Entrar no Canto de ${escapeAttr(c.name)}">${characterVisual(c,'character-portrait-sprite')}</button>
      <div class="inhabitant-copy">
        <span class="inhabitant-role">${escapeHtml(c.role)}</span>
        <h3>${escapeHtml(c.name)}</h3>
        <p>${escapeHtml(abilities[slug]||c.bio||'Habitante do AVESSO.')}</p>
        <div class="inhabitant-status"><span>${escapeHtml(p.location||c.home_location||'local desconhecido')}</span><span>${escapeHtml(p.status||c.presence_state||'???')}</span></div>
        <small>${escapeHtml(notes[slug])}</small>
        <button type="button" class="inhabitant-canto-btn" data-canto-habitante="${slug}">entrar no canto →</button>
      </div>
    </article>`;
  }).join('');
  if(state.tab!=='residents'||viewVersion!==state.viewVersion)return;
  $('#feed-list').innerHTML=`
    <section class="inhabitants-world">
      <div class="world-grid-noise"></div>
      <header class="inhabitants-hero">
        <span class="world-kicker">AVESSO.EXE // QUEM É QUEM</span>
        <h2>HABITANTES DO <em>AVESSO</em></h2>
        <p>Você não entrou numa rede. Entrou na casa deles. Seu perfil é só um Canto alugado dentro de um computador que claramente desenvolveu vida própria sem consultar o jurídico.</p>
        <div class="world-rule">A REDE NÃO PERTENCE A NÓS. <strong>PERTENCE A ELES.</strong></div>
      </header>
      <div class="inhabitants-map">
        <div class="map-wire wire-a"></div><div class="map-wire wire-b"></div><div class="map-wire wire-c"></div>
        ${cards}
      </div>
      <footer class="world-footer"><span>AVESSO.SYS // HABITANTES V1.0</span><b>ESTE É SÓ O COMEÇO.</b><span>O MUNDO DO AVESSO CONTINUA...</span></footer>
    </section>`;
}
function stopPlazaRealtime(){
  clearConnectionSource('plaza');
  if(state.plazaChannel){supabase.removeChannel(state.plazaChannel);state.plazaChannel=null;}
}
function startPlazaRealtime(){
  stopPlazaRealtime();
  if(!state.profile?.id)return;
  const plazaChannel=supabase.channel(`avesso-plaza-${state.profile.id}-${Date.now()}`)
    .on('postgres_changes',{event:'*',schema:'public',table:'plaza_messages'},()=>{if(state.tab==='plaza')loadPlazaMessages();});
  state.plazaChannel=plazaChannel;
  plazaChannel.subscribe(status=>{
      if(state.plazaChannel!==plazaChannel)return;
      const dot=$('#plaza-realtime-status');
      if(dot)dot.textContent=status==='SUBSCRIBED'?'● realtime // conectado':'○ conectando…';
      if(status==='SUBSCRIBED'&&navigator.onLine)setConnectionHealth('online','','plaza');
      else if(['CHANNEL_ERROR','TIMED_OUT'].includes(status)&&navigator.onLine)setConnectionHealth('reconnecting','','plaza');
    });
}
async function loadPlazaMessages(){
  if(state.tab!=='plaza')return;
  const {data,error}=await supabase.from('plaza_messages')
    .select('id,user_id,character_id,body,reply_to,created_at')
    .order('created_at',{ascending:false}).limit(60);
  if(error)return;
  const messages=[...(data||[])].reverse().filter((m,i,arr)=>{
    const prev=arr[i-1];
    if(!m.character_id||!prev||prev.character_id!==m.character_id)return true;
    const same=String(prev.body||'').trim()===String(m.body||'').trim();
    const close=Math.abs(new Date(m.created_at)-new Date(prev.created_at))<120000;
    return !(same&&close);
  });
  const userIds=[...new Set(messages.map(m=>m.user_id).filter(Boolean))];
  let profiles={};
  if(userIds.length){
    const {data:ps}=await supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',userIds);
    profiles=Object.fromEntries((ps||[]).map(p=>[p.id,p]));
  }
  const log=$('#plaza-chat-log'); if(!log)return;
  log.innerHTML=messages.map(m=>{
    if(m.character_id){
      const c=state.world.charactersById[m.character_id]||state.world.characters.npc;
      return `<article class="plaza-message npc-message" data-plaza-message="${m.id}">${characterVisual(c,'plaza-msg-avatar')}<div><header><strong>${escapeHtml(c?.name||'NPC')}</strong><span>hoje ${new Date(m.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span></header><p>${plazaBodyHtml(m.body)}</p></div></article>`;
    }
    const p=profiles[m.user_id]||{};
    return `<article class="plaza-message${m.user_id===state.profile.id?' own-message':''}" data-plaza-message="${m.id}"><button class="plaza-avatar" data-profile-id="${m.user_id}">${avatarHtml(p.avatar_url,p.display_name||'?')}</button><div><header><button class="user-link" data-profile-id="${m.user_id}">${identityNameHtml(m.user_id,p.display_name||'alguém')}</button><span>hoje ${new Date(m.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span></header><p>${plazaBodyHtml(m.body)}</p></div></article>`;
  }).join('')||'<div class="plaza-empty">A praça está vazia. O NPC está fingindo que isso era parte do planejamento urbano.</div>';
  bindProfileLinks();
  const stickBottom=!log.dataset.pcOpened||log.scrollHeight-log.scrollTop-log.clientHeight<160;
  log.dataset.pcOpened='1';
  if(stickBottom){const toEnd=()=>{log.scrollTop=log.scrollHeight;};requestAnimationFrame(toEnd);setTimeout(toEnd,80);setTimeout(toEnd,300);}
  const lastNpc=[...messages].reverse().find(m=>m.character_id);
  const speech=$('#npc-speech');
  if(lastNpc&&speech){
    speech.innerHTML='\u201c'+escapeHtml(String(lastNpc.body||'').slice(0,160))+'\u201d<small>• avisos do dono</small>';
    if(plazaLastNpcMessageId&&plazaLastNpcMessageId!==lastNpc.id){
      const stage=$('#npc-stage');
      if(stage){stage.classList.remove('npc-spoke');void stage.offsetWidth;stage.classList.add('npc-spoke');}
    }
    plazaLastNpcMessageId=lastNpc.id;
  }
}
async function sendPlazaMessage(body,forceNpc=false){
  const text=String(body||'').trim().slice(0,280);
  if(!text)return;
  const {data,error}=await supabase.from('plaza_messages').insert({user_id:state.profile.id,body:text}).select('id').single();
  if(error)return rateLimitToast(error,'A mensagem caiu entre os bancos da praça.');
  trackAction('plaza_chat','plaza',{message:text.slice(0,90)});
  await loadPlazaMessages();
  const mentionNpc=/@?npc\b/i.test(text);
  if((forceNpc||mentionNpc||Math.random()<0.45)&&!plazaNpcAskInFlight){
    plazaNpcAskInFlight=true;
    plazaNpcTyping(true);
    askWorldCharacter('plaza_chat',{character:'npc',silent:true,action_type:'plaza_chat',surface:'plaza',metadata:{message:text,message_id:data.id}}).then(()=>setTimeout(()=>{plazaNpcAskInFlight=false;plazaNpcTyping(false);loadPlazaMessages();},180));
  }
}

let plazaPresenceTimer=null;
let plazaNpcAskInFlight=false;
let plazaNpcGreetedThisSession=false;
let plazaLastNpcMessageId=null;
function plazaBodyHtml(body){
  const text=String(body||'');
  const img=text.trim().match(/^https:\/\/[^\s]+\/storage\/v1\/object\/public\/post-images\/[^\s]+\.(?:png|jpe?g|webp|gif)$/i);
  if(img)return `<a class="pc-msg-image" href="${escapeAttr(text.trim())}" target="_blank" rel="noopener"><img src="${escapeAttr(text.trim())}" alt="imagem enviada na Praça" loading="lazy" decoding="async"></a>`;
  return renderEmoticonText(text);
}
function plazaNpcTyping(on){
  const t=$('#plaza-typing'); if(t)t.hidden=!on;
  const stage=$('#npc-stage'); if(stage)stage.classList.toggle('npc-talking',!!on);
}
async function loadPlazaPresence(){
  const box=$('#plaza-presence'); if(!box||state.tab!=='plaza')return;
  const graceIso=new Date(Date.now()-90000).toISOString();
  const {data,error}=await supabase.from('profiles')
    .select('id,display_name,handle,avatar_url,status_message,presence_mode,last_seen,online_until,away_after_minutes')
    .gt('online_until',graceIso).neq('presence_mode','invisible')
    .order('last_seen',{ascending:false}).limit(14);
  if(error||state.tab!=='plaza')return;
  const present=(data||[]).filter(p=>presenceView(p).mode!=='offline');
  present.forEach(p=>{state.plazaSeenAt[p.id]=Date.now();noteFriendPresence(p);});
  let people=present.slice();
  if(!people.some(p=>p.id===state.profile.id)&&state.profile?.id){
    people.unshift({id:state.profile.id,display_name:state.profile.display_name,handle:state.profile.handle,avatar_url:state.profile.avatar_url,presence_mode:state.profile.presence_mode,online_until:new Date(Date.now()+60000).toISOString(),last_seen:new Date().toISOString()});
  }
  people.sort((a,b)=>(a.id===state.profile.id?-1:b.id===state.profile.id?1:0));
  const total=people.length;
  const countEl=$('#pc-presence-count'); if(countEl)countEl.textContent=`NA PRAÇA AGORA • ${total} ONLINE`;
  const partEl=$('#pc-participants'); if(partEl)partEl.textContent=`${total} participante${total===1?'':'s'}`;
  box.innerHTML=people.map(p=>{const self=p.id===state.profile.id;const mode=self?(presenceView(p).mode==='away'?'away':'online'):presenceView(p).mode;const nome=(p.display_name||p.handle||'alguém')+(self?' (você)':'');const rotulo=nome+(p.handle?' @'+p.handle:'')+' • '+(mode==='away'?'ausente':'online');return `<button class="plaza-presence-person pc-presence-avatar${self?' is-self':''}" data-profile-id="${p.id}" title="${escapeAttr(rotulo)}" aria-label="${escapeAttr(rotulo+(self?' — seu Canto':' — ver o Canto'))}">${avatarHtml(p.avatar_url,p.display_name||'?')}<i class="pc-presence-dot ${mode}" aria-hidden="true"></i><span class="pc-presence-tip" role="tooltip">${escapeHtml(nome)}${p.handle?` <small>@${escapeHtml(p.handle)}</small>`:''}</span></button>`;}).join('');
  box.querySelectorAll('.pc-presence-avatar').forEach(el=>{let timer=null,longo=false;el.addEventListener('pointerdown',()=>{longo=false;timer=setTimeout(()=>{longo=true;el.classList.add('show-tip');setTimeout(()=>el.classList.remove('show-tip'),1600);},450);});['pointerup','pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,()=>clearTimeout(timer)));el.addEventListener('click',e=>{if(longo){e.preventDefault();e.stopPropagation();longo=false;}},true);});
}
function plazaNpcGreeting(){
  try{
    const key='avesso-npc-greet-at';
    if(plazaNpcGreetedThisSession||plazaNpcAskInFlight)return;
    const last=Number(localStorage.getItem(key)||0);
    if(Date.now()-last<25*60*1000)return;
    plazaNpcGreetedThisSession=true;
    localStorage.setItem(key,String(Date.now()));
    if(Math.random()>0.7)return;
    plazaNpcAskInFlight=true;
    plazaNpcTyping(true);
    askWorldCharacter('plaza_chat',{character:'npc',silent:true,action_type:'plaza_chat',surface:'plaza',metadata:{event:'plaza_enter',message:'(acabei de entrar na Praça Central)'}})
      .then(()=>setTimeout(()=>{plazaNpcAskInFlight=false;plazaNpcTyping(false);loadPlazaMessages();},220));
  }catch{}
}
async function renderPlaza(){
  if(state.tab!=='plaza')return;
  const npc=state.world.characters.npc;
  $('#feed-status').classList.add('hidden');
  $('#feed-list').innerHTML=`<section class="plaza-world plaza-live plaza-conceito">
    <div class="pc-window">
      <header class="pc-titlebar">
        <span class="pc-dots" aria-hidden="true"><i></i><i></i><i></i></span>
        <h2>PRAÇA CENTRAL – MUNDO DIGITAL AVESSO</h2>
        <span class="pc-title-icons">
          <button type="button" id="pc-help" title="Rever a introdução" aria-label="Rever a introdução">?</button>
          <button type="button" id="pc-settings" title="Seu Canto e configurações" aria-label="Seu Canto e configurações">⚙</button>
          <span class="pc-wifi" title="Conexão da Praça" aria-hidden="true">≋</span>
          <span class="live-dot" id="plaza-realtime-status" role="status">○ conectando…</span>
        </span>
      </header>
      <div class="pc-subbar" aria-hidden="true"></div>
      <div class="pc-presence-row">
        <span class="pc-presence-label" id="pc-presence-count">NA PRAÇA AGORA • … ONLINE</span>
        <div id="plaza-presence" class="plaza-presence" aria-label="Quem está na Praça agora"><span class="plaza-presence-empty">olhando quem está na praça…</span></div>
      </div>
      <div class="pc-npc-band">
        <div class="npc-stage" id="npc-stage" role="button" tabindex="0" aria-label="NPC, dono da Praça Central. Toque para cumprimentar.">
          <div class="npc-stage-art" role="img" aria-label="Arte oficial do NPC"></div>
          <i class="npc-pixel p1" aria-hidden="true"></i><i class="npc-pixel p2" aria-hidden="true"></i><i class="npc-pixel p3" aria-hidden="true"></i>
        </div>
        <div class="plaza-npc-speech" id="npc-speech">“Oi! Você chegou. A praça estava te esperando — eu sempre espero.”<small>• avisos do dono</small></div>
        <div class="plaza-actions">
          <button data-npc-prompt="NPC, conversa comigo um pouco.">[ conversar ]</button>
          <button data-npc-prompt="Qual é o rumor de hoje na Praça?">[ rumor ]</button>
          <button data-npc-prompt="NPC, me apresenta pra alguém da praça?">[ me apresenta pra alguém ]</button>
        </div>
      </div>
      <section class="plaza-chat-room">
        <header class="pc-chat-head">CHAT • sala: praça-central • canal público • <span id="pc-participants">… participantes</span></header>
        <div id="plaza-chat-log" class="plaza-chat-log"></div>
        <div id="plaza-typing" class="plaza-typing" hidden><span class="plaza-typing-dots"><i></i><i></i><i></i></span> NPC está digitando…</div>
        <form id="plaza-chat-form" class="plaza-chat-form">
          <span class="pc-you">🔒 Você: conectado como @${escapeHtml(state.profile?.handle||'visitante')}</span>
          <textarea id="plaza-chat-input" maxlength="280" rows="1" autocomplete="off" placeholder="Digite sua mensagem.. (Shift+Enter para quebrar linha)" title="@npc lê isto" aria-label="Mensagem para a Praça Central"></textarea>
          <button type="button" class="pc-tool" id="pc-arquivo" title="Enviar uma imagem para a Praça">📎 arquivo</button>
          <input type="file" id="pc-arquivo-file" accept="image/*" hidden>
          <span class="pc-emoticon-wrap"><button type="button" class="pc-tool" id="pc-emoticons" title="Avessícones" aria-haspopup="true" aria-expanded="false">:)</button><span class="feed-emoticon-palette pc-emoticon-palette hidden" id="pc-emoticon-palette">${avessoEmoticonButtons('data-pc-emoticon')}</span></span>
          <button type="submit" class="pc-send" aria-label="Enviar mensagem para a Praça">[ Enviar ]</button>
        </form>
      </section>
    </div>
  </section>`;
  await loadPlazaMessages();
  loadPlazaPresence();
  clearInterval(plazaPresenceTimer);
  plazaPresenceTimer=setInterval(()=>{if(state.tab==='plaza'){if(!document.hidden)loadPlazaPresence();}else clearInterval(plazaPresenceTimer);},60000);
  plazaNpcGreeting();
  startPlazaRealtime();
  trackAction('plaza_opened','plaza');
  $('#plaza-chat-form').onsubmit=async e=>{
    e.preventDefault();
    const input=$('#plaza-chat-input'); const text=input.value.trim(); if(!text)return;
    input.value=''; await sendPlazaMessage(text,false);
  };
  $$('[data-npc-prompt]').forEach(b=>b.onclick=async()=>{
    const prompt=b.dataset.npcPrompt;
    await sendPlazaMessage(prompt,true);
  });
  $('#pc-help')?.addEventListener('click',()=>openOnboarding({force:true}));
  $('#pc-settings')?.addEventListener('click',()=>document.querySelector('[data-app-tab="profile"]')?.click());
  const pcInput=$('#plaza-chat-input');
  pcInput?.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#plaza-chat-form')?.requestSubmit();}
  });
  const pcPalette=$('#pc-emoticon-palette'),pcEmoBtn=$('#pc-emoticons');
  pcEmoBtn?.addEventListener('click',()=>{
    const open=pcPalette.classList.toggle('hidden')===false;
    pcEmoBtn.setAttribute('aria-expanded',String(open));
  });
  pcPalette?.querySelectorAll('[data-pc-emoticon]').forEach(b=>b.onclick=()=>{
    if(!pcInput)return;
    pcInput.value=(pcInput.value+' '+b.dataset.pcEmoticon+' ').slice(0,280);
    pcPalette.classList.add('hidden');pcEmoBtn?.setAttribute('aria-expanded','false');pcInput.focus();
  });
  const pcFile=$('#pc-arquivo-file');
  $('#pc-arquivo')?.addEventListener('click',()=>pcFile?.click());
  pcFile?.addEventListener('change',async()=>{
    const file=pcFile.files?.[0];pcFile.value='';
    if(!file)return;
    if(!file.type.startsWith('image/'))return toast('Na Praça, arquivo por enquanto é imagem.');
    try{
      toast('Enviando imagem para a Praça…');
      const optimized=file.type==='image/gif'?file:await compressImageFile(file,{maxEdge:1400,quality:.82});
      const ext=(optimized.name.split('.').pop()||'webp').replace(/[^a-z0-9]/gi,'').toLowerCase();
      const path=`${state.profile.id}/praca/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const {error}=await supabase.storage.from('post-images').upload(path,optimized,{cacheControl:'31536000',upsert:false,contentType:optimized.type});
      if(error)throw error;
      const url=supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl;
      await sendPlazaMessage(url,false);
    }catch(err){toast('A imagem caiu entre os bancos da praça.');}
  });
}
function towerFallbackEvent(){
  return {title:'VIDA REAL É BETA',description:'O produto final segue sem previsão. O Rei recomenda conversar com alguém antes que isso vire feature paga.',config:{kind:'campanha',cta:'subir na torre',importance:'normal'}};
}
function kingEventKind(event){return String(event?.config?.kind||'campanha').toUpperCase();}
function renderTowerEventCard(event=towerFallbackEvent()){
  const box=$('#tower-live');if(!box)return;
  const safeEvent=event||towerFallbackEvent();
  box.innerHTML=`<div class="tower-crown">♛</div><span class="section-code">TORRE DO ENGAJAMENTO // ${escapeHtml(kingEventKind(safeEvent))}</span><h3>${escapeHtml(safeEvent.title||'Mensagem do Rei')}</h3><p>${escapeHtml(safeEvent.description||'O Rei está preparando uma campanha desnecessariamente estratégica.')}</p><small class="tower-event-cta">→ ${escapeHtml(safeEvent.config?.cta||'subir na torre')}</small><button id="open-tower">subir na torre →</button>`;
  $('#open-tower').onclick=()=>document.querySelector('[data-app-tab="tower"]')?.click();
}
async function latestKingEvents(limit=6){
  const {data}=await supabase.from('world_events').select('*')
    .eq('status','active')
    .contains('config',{creator:'rei_engajamento'})
    .order('created_at',{ascending:false})
    .limit(limit);
  return data||[];
}
async function refreshKingBroadcast({ensure=false}={}){
  if(!state.session||!state.profile)return null;
  let event=null;
  if(ensure){
    try{
      const {data,error}=await supabase.functions.invoke('king-broadcast',{body:{}});
      if(!error)event=data?.event||null;
    }catch{}
  }
  if(!event)event=(await latestKingEvents(1))[0]||null;
  renderTowerEventCard(event||towerFallbackEvent());
  return event;
}
function scheduleTowerPulse(){
  clearTimeout(state.world.towerTimer);
  if(!state.session)return;
  const run=async()=>{
    await refreshKingBroadcast({ensure:true});
    state.world.towerTimer=setTimeout(run,(9+Math.random()*3)*60*1000);
  };
  state.world.towerTimer=setTimeout(run,3500);
}
async function renderTowerPage(){
  if(state.tab!=='tower')return;
  const king=state.world.characters.rei_engajamento;
  $('#feed-status').classList.add('hidden');
  const events=await latestKingEvents(6);
  const featured=events[0]||towerFallbackEvent();
  const cards=events.length?events.map(event=>`<article class="tower-event-card"><b>${escapeHtml(kingEventKind(event))}</b><h3>${escapeHtml(event.title)}</h3><p>${escapeHtml(event.description)}</p><small>→ ${escapeHtml(event.config?.cta||'participar sem formulário')}</small></article>`).join(''):`<article class="tower-event-card"><b>CAMPANHA</b><h3>${escapeHtml(featured.title)}</h3><p>${escapeHtml(featured.description)}</p><small>→ ${escapeHtml(featured.config?.cta||'subir na torre')}</small></article>`;
  $('#feed-list').innerHTML=`<section class="tower-world">
    <div class="tower-header"><span>♛ TORRE DO ENGAJAMENTO</span><h2>PROPAGANDA, CAOS E OPORTUNIDADES™</h2><p>O Rei publica campanhas e eventos aqui. A boa notícia: ele perdeu o direito de aparecer a cada três minutos na sua tela.</p></div>
    <div class="tower-king">${characterVisual(king,'tower-king-hq')}<div><span class="section-code">${escapeHtml(kingEventKind(featured))} // AGORA</span><h3>${escapeHtml(featured.title)}</h3><p>${escapeHtml(featured.description)}</p></div></div>
    <div class="tower-event-feed">${cards}</div>
    <button id="tower-refresh" class="tower-refresh">atualizar boletim da torre</button>
  </section>`;
  renderTowerEventCard(featured);
  trackAction('tower_opened','tower');
  $('#tower-refresh').onclick=async()=>{await refreshKingBroadcast({ensure:true});if(state.tab==='tower')renderTowerPage();};
}

async function acceptedFriendProfiles(){
  if(!state.profile?.id)return[];
  const {data:rels,error:relError}=await supabase.from('friendships').select('requester_id,addressee_id,status')
    .eq('status','accepted')
    .or(`requester_id.eq.${state.profile.id},addressee_id.eq.${state.profile.id}`);
  if(relError){
    console.warn('AVESSO presence friendships',relError);
    return null;
  }
  const ids=[...new Set((rels||[]).map(r=>r.requester_id===state.profile.id?r.addressee_id:r.requester_id).filter(Boolean))];
  if(!ids.length)return[];
  const {data,error}=await supabase.from('profiles').select('id,display_name,handle,avatar_url,status_message,presence_mode,last_seen,online_until,away_after_minutes,now_playing_title,now_playing_artist,now_playing_source,now_playing_url,now_playing_updated_at,now_playing_manual,listening_visible,chat_listening_visible').in('id',ids);
  if(error){
    console.warn('AVESSO presence profiles',error);
    return null;
  }
  return data||[];
}
async function profileById(id,{fresh=false}={}){
  if(!id)return null;
  if(!fresh&&id===state.profile?.id)return state.profile;
  const cached=profileLookupCache.get(id);
  if(!fresh&&cached&&cached.expiresAt>Date.now())return cached.value;
  const {data}=await supabase.from('profiles').select('id,display_name,handle,avatar_url,status_message,presence_mode,last_seen,online_until,listening_visible,chat_listening_visible,now_playing_title,now_playing_artist,now_playing_source,now_playing_url,now_playing_updated_at,now_playing_manual,away_after_minutes').eq('id',id).maybeSingle();
  if(data)primeProfileLookup(data);
  return data||null;
}
function cachedPresenceEntry(profile){
  const mode=presenceView(profile).mode;
  const lastSeen=profile?.last_seen?new Date(profile.last_seen).getTime():0;
  const leaseEnd=profile?.online_until?new Date(profile.online_until).getTime():0;
  return {mode,lastSeen,offlineSince:mode==='offline'?Math.max(lastSeen,leaseEnd||0):0,profile};
}
function shouldNotifyFriendOnline(previous,next){
  if(previous?.mode!=='offline'||next?.mode!=='online')return false;
  const offlineSince=Number(previous.offlineSince||previous.lastSeen||0);
  return Boolean(offlineSince&&Date.now()-offlineSince>=60000);
}
function renderOnlineFriendsDock(){
  const dock=$('#online-friends-dock'),list=$('#online-friends-list'),count=$('#online-friends-count');
  if(!dock||!list||!count||!state.profile)return;
  ageFriendPresenceCache(false);
  const entries=Object.values(state.friendPresence||{})
    .filter(entry=>entry?.profile&&!isPeerBlocked(entry.profile.id))
    .sort((a,b)=>{
      const rank={online:0,away:1,offline:2};
      const d=(rank[a.mode]??9)-(rank[b.mode]??9);
      return d||String(a.profile.display_name||'').localeCompare(String(b.profile.display_name||''),'pt-BR');
    });
  const onlineCount=entries.filter(entry=>entry.mode==='online').length;
  count.textContent=onlineCount;
  if(!state.friendPresenceReady&&!entries.length){
    list.innerHTML='<div class="online-friends-empty online-friends-sync">⌁ sincronizando cúmplices...</div>';
  }else{
    const zeroOnline=entries.length&&onlineCount===0
      ?'<div class="online-friends-empty online-friends-none">◌ ninguém online agora // a rede ficou estranhamente quieta.</div>'
      :'';
    list.innerHTML=zeroOnline+(entries.map(entry=>{
      const friend=entry.profile;
      const np=entry.mode==='offline'?null:nowPlayingView(friend);
      const statusLabel=entry.mode==='online'?'online':entry.mode==='away'?'ausente':'offline';
      return `<button class="online-friend-item ${entry.mode}" data-online-friend="${friend.id}" type="button">
        <span class="online-friend-avatar">${avatarHtml(friend.avatar_url,friend.display_name)}</span>
        <span class="online-friend-copy"><b>${identityNameHtml(friend.id,friend.display_name)}</b><small>@${escapeHtml(friend.handle)}</small><strong><i class="presence-dot ${entry.mode}"></i> ${statusLabel}</strong><span class="online-friend-status-message">${escapeHtml(friend.status_message||'sem status. provavelmente ocupado existindo.')}</span><em>${np?`♫ ${escapeHtml(np.title)}`:entry.mode==='offline'?'◌ fora da rede':'♫ silêncio detectado'}</em></span>
      </button>`;
    }).join('')||'<div class="online-friends-empty">Nenhum cúmplice adicionado ainda. Estatisticamente tranquilo.</div>');
  }
  list.querySelectorAll('[data-online-friend]').forEach(b=>b.onclick=()=>openQuickFriendChat(b.dataset.onlineFriend));
  dock.classList.remove('hidden');
  dock.classList.toggle('collapsed',state.onlineDockCollapsed);
  $('#online-friends-toggle')?.setAttribute('aria-expanded',String(!state.onlineDockCollapsed));
}
function setupOnlineFriendsDock(){
  state.onlineDockCollapsed=window.matchMedia('(max-width:760px)').matches;
  const toggle=$('#online-friends-toggle');
  if(toggle)toggle.onclick=()=>{
    state.onlineDockCollapsed=!state.onlineDockCollapsed;
    renderOnlineFriendsDock();
  };
  renderOnlineFriendsDock();
}
async function refreshFriendPresenceCache({notify=true}={}){
  const friends=await acceptedFriendProfiles();
  if(friends===null){
    state.friendPresenceReady=Object.keys(state.friendPresence||{}).length>0;
    renderOnlineFriendsDock();
    return false;
  }
  const next={};
  for(const friend of friends){
    const previous=state.friendPresence[friend.id];
    const entry=cachedPresenceEntry(friend);
    if(entry.mode==='offline'&&Date.now()-(state.plazaSeenAt[friend.id]||0)<120000)entry.mode='online';
    next[friend.id]=entry;
    if(notify&&shouldNotifyFriendOnline(previous,entry)&&!isPeerMuted(friend.id)&&onlineNoticeAllowed(friend.id)){
      socialNotify({
        title:`${friend.display_name||'Um amigo'} entrou no AVESSO`,
        body:'Online agora. Uma notificação basta; o modem não precisa de bis.',
        avatar:friend.avatar_url||'',
        kind:'online',
        target:{type:'chat',id:friend.id},
        action:()=>openQuickFriendChat(friend.id)
      });
    }
    if(state.chatWindowOpen&&state.directPeerId===friend.id)updateChatPeerHeader(friend);
  }
  state.friendPresence=next;
  state.friendPresenceReady=true;
  renderOnlineFriendsDock();
  return true;
}
async function primeFriendPresenceCache(){
  state.friendPresenceReady=false;
  renderOnlineFriendsDock();
  const ok=await refreshFriendPresenceCache({notify:false});
  if(!ok)setTimeout(()=>refreshFriendPresenceCache({notify:false}),2500);
}
function ageFriendPresenceCache(render=true){
  Object.values(state.friendPresence||{}).forEach(entry=>{
    if(!entry?.profile)return;
    entry.mode=presenceView(entry.profile).mode;
    // Fonte única: quem a faixa da Praça viu online há pouco não cai
    // para offline na lateral por snapshot velho (oscilação).
    if(entry.mode==='offline'&&Date.now()-(state.plazaSeenAt[entry.profile.id]||0)<120000)entry.mode='online';
  });
  if(render)renderOnlineFriendsDock();
}
function startFriendPresenceWatch(){
  clearInterval(state.presenceWatchTimer);
  ageFriendPresenceCache();
  refreshFriendPresenceCache({notify:false});
  state.presenceWatchTimer=setInterval(()=>{if(!document.hidden)refreshFriendPresenceCache({notify:true});},45000);
}
function onlineNoticeAllowed(profileId){
  const key=`avesso.online.notice.${profileId}`;
  const last=Number(state.onlineNoticeAt?.[profileId]||localStorage.getItem(key)||0);
  if(Date.now()-last<3*60*1000)return false;
  state.onlineNoticeAt[profileId]=Date.now();
  try{localStorage.setItem(key,String(Date.now()));}catch{}
  return true;
}
function noteFriendPresence(profile){
  if(!profile?.id||!Object.prototype.hasOwnProperty.call(state.friendPresence,profile.id))return;
  const prev=state.friendPresence[profile.id];
  const next=cachedPresenceEntry(profile);
  state.friendPresence[profile.id]=next;
  renderOnlineFriendsDock();
  if(state.chatWindowOpen&&state.directPeerId===profile.id)updateChatPeerHeader(profile);
  if(shouldNotifyFriendOnline(prev,next)&&!isPeerMuted(profile.id)&&onlineNoticeAllowed(profile.id)){
    socialNotify({
      title:`${profile.display_name||'Um amigo'} entrou no AVESSO`,
      body:'Online agora. Uma notificação basta; o modem não precisa de bis.',
      avatar:profile.avatar_url||'',
      kind:'online',
      target:{type:'chat',id:profile.id},
      action:()=>openQuickFriendChat(profile.id)
    });
  }
}
function stopDirectRealtime({resetWatch=true}={}){
  clearTimeout(state.directReconnectTimer);state.directReconnectTimer=null;
  clearInterval(state.directPollTimer);state.directPollTimer=null;
  if(resetWatch){
    state.directWatchStartedAt=null;
    state.directSeenIds=new Set();
  }
  const channel=state.directChannel;
  state.directChannel=null;
  state.directChannelStatus='CLOSED';
  if(channel)supabase.removeChannel(channel);
}
function rememberDirectMessage(id){
  if(!id)return false;
  if(state.directSeenIds.has(id))return false;
  state.directSeenIds.add(id);
  if(state.directSeenIds.size>400){
    const first=state.directSeenIds.values().next().value;
    state.directSeenIds.delete(first);
  }
  return true;
}
function scheduleDirectReconnect(){
  if(state.directReconnectTimer||!state.profile?.id||!state.directWatchStartedAt)return;
  state.directReconnectTimer=setTimeout(()=>{
    state.directReconnectTimer=null;
    if(state.directChannel){supabase.removeChannel(state.directChannel);state.directChannel=null;}
    startDirectRealtime();
  },1400);
}
async function directAttachmentUrl(path){
  if(!path)return'';
  const cached=state.directAttachmentUrlCache[path];
  if(cached&&cached.expiresAt>Date.now()+30000)return cached.url;
  const {data}=await supabase.storage.from('avesso-chat').createSignedUrl(path,3600);
  const url=data?.signedUrl||'';
  if(url)state.directAttachmentUrlCache[path]={url,expiresAt:Date.now()+3300000};
  return url;
}
async function hydrateDirectMessage(m){
  if(!m?.attachment_path)return m;
  return {...m,attachment_url:await directAttachmentUrl(m.attachment_path)};
}
async function hydrateDirectMessages(rows=[]){
  const safe=rows.filter(Boolean);
  if(!safe.length)return[];
  const ids=safe.map(x=>x.id).filter(Boolean);
  const replyIds=[...new Set(safe.map(x=>x.reply_to_id).filter(Boolean))];
  const [reactionRes,replyRes]=await Promise.all([
    ids.length?supabase.from('direct_message_reactions').select('message_id,user_id,reaction,created_at,updated_at').in('message_id',ids):Promise.resolve({data:[]}),
    replyIds.length?supabase.from('direct_messages').select('id,sender_id,body,message_kind,deleted_at').in('id',replyIds):Promise.resolve({data:[]})
  ]);
  const reactionsBy={};
  (reactionRes.data||[]).forEach(r=>(reactionsBy[r.message_id]??=[]).push(r));
  const replies=Object.fromEntries((replyRes.data||[]).map(r=>[r.id,r]));
  return Promise.all(safe.map(async row=>({
    ...(await hydrateDirectMessage(row)),
    reactions:reactionsBy[row.id]||[],
    reply_to:row.reply_to_id?(replies[row.reply_to_id]||null):null
  })));
}
function chatNearBottom(log=$('#dm-log')){
  if(!log)return true;
  return log.scrollHeight-log.scrollTop-log.clientHeight<120;
}
function showNewDirectMessageIndicator(){
  const host=$('.dm-msn-conversation');if(!host)return;
  let button=$('#dm-new-messages');
  if(!button){
    button=document.createElement('button');
    button.id='dm-new-messages';
    button.className='dm-new-messages';
    button.type='button';
    button.textContent='↓ novas mensagens';
    host.appendChild(button);
    button.onclick=()=>{const log=$('#dm-log');if(log)log.scrollTo({top:log.scrollHeight,behavior:'smooth'});button.remove();};
  }
}
function appendDirectMessage(m,{replaceId=null}={}){
  const log=$('#dm-log');if(!log||!m)return;
  if(m.id&&log.querySelector(`[data-dm-id="${CSS.escape(String(m.id))}"]`))return;
  const mine=m.sender_id===state.profile.id;
  const shouldStick=mine||chatNearBottom(log);
  const html=dmMessageHtml(m);
  if(replaceId){
    const old=log.querySelector(`[data-dm-id="${CSS.escape(String(replaceId))}"]`);
    if(old){old.outerHTML=html;bindDirectMessageActions(log);if(shouldStick)log.scrollTop=log.scrollHeight;return;}
  }
  log.querySelector('.dm-empty')?.remove();
  log.insertAdjacentHTML('beforeend',html);
  bindDirectMessageActions(log);
  if(shouldStick){
    log.scrollTop=log.scrollHeight;
    $('#dm-new-messages')?.remove();
  }else showNewDirectMessageIndicator();
}
async function markDirectDelivered(id){
  if(!id||!state.profile?.id)return;
  await supabase.from('direct_messages').update({delivered_at:new Date().toISOString()})
    .eq('id',id).eq('recipient_id',state.profile.id).is('delivered_at',null);
}
async function markDirectRead(id){
  if(!id||!state.profile?.id)return;
  const now=new Date().toISOString();
  await supabase.from('direct_messages').update({read_at:now,delivered_at:now})
    .eq('id',id).eq('recipient_id',state.profile.id).is('read_at',null);
}
function pulseIncomingChat(){
  const win=$('#dm-floating-window');if(!win)return;
  clearTimeout(state.incomingMessagePulseTimer);
  win.classList.remove('incoming-pulse');
  void win.offsetWidth;
  win.classList.add('incoming-pulse');
  state.incomingMessagePulseTimer=setTimeout(()=>win.classList.remove('incoming-pulse'),6200);
}
async function showIncomingChatMinimized(peerId){
  if(!peerId)return;
  state.chatWindowMinimized=true;
  await openChatWindow(peerId,{keepMinimized:true,markRead:false});
  state.chatWindowMinimized=true;
  const win=ensureChatWindow();
  win.classList.add('minimized');
  win.classList.remove('hidden');
  applyChatGeometry();
  pulseIncomingChat();
}
async function receiveIncomingDirectMessage(m,{source='realtime'}={}){
  if(!m?.id||m.recipient_id!==state.profile?.id||m.sender_id===state.profile.id)return;
  if(!rememberDirectMessage(m.id))return;
  markDirectDelivered(m.id);
  const sender=await profileById(m.sender_id);
  const attention=m.message_kind==='attention';
  const muted=isPeerMuted(m.sender_id);
  if(!muted){
    socialNotify({
      title:attention?`${sender?.display_name||'Alguém'} chamou sua atenção`:`Mensagem de ${sender?.display_name||'alguém'}`,
      body:attention?'CHAMAR ATENÇÃO. O protocolo de 2006 foi executado.':(m.message_kind==='image'?'enviou uma imagem':m.message_kind==='audio'?'enviou uma mensagem de voz':m.message_kind==='file'?'enviou um arquivo':String(m.body||'').slice(0,90)),
      avatar:sender?.avatar_url||'',
      kind:attention?'attention':'message',
      sound:!attention,
      target:{type:'chat',id:m.sender_id},
      action:()=>openFriendChat(m.sender_id)
    });
  }

  const sameChat=state.chatWindowOpen&&state.directPeerId===m.sender_id;
  if(attention&&!muted){
    await receiveAttention(m.sender_id,m);
  }else if(sameChat){
    const hydrated=(await hydrateDirectMessages([m]))[0]||m;
    appendDirectMessage(hydrated);
    bindDirectMessageActions($('#dm-log'));
    if(state.chatWindowMinimized){
      pulseIncomingChat();
    }else if(!document.hidden&&document.hasFocus()){
      markDirectRead(m.id);
    }
  }else if(!muted){
    await showIncomingChatMinimized(m.sender_id);
  }

  if(state.tab==='messages'&&!sameChat)renderMessagesPage();
}
async function pollDirectInbox(){
  if(!state.profile?.id||!state.directWatchStartedAt)return;
  const {data,error}=await supabase.from('direct_messages')
    .select('*')
    .eq('recipient_id',state.profile.id)
    .is('read_at',null)
    .gt('created_at',state.directWatchStartedAt)
    .order('created_at',{ascending:true})
    .limit(30);
  if(error)return;
  const rows=(data||[]).slice().reverse();
  for(const m of rows)await receiveIncomingDirectMessage(m,{source:'poll'});
  if(rows.length)state.directWatchStartedAt=rows[rows.length-1].created_at;
}
function startDirectFallbackPoll(){
  clearInterval(state.directPollTimer);
  let ticks=0;
  state.directPollTimer=setInterval(()=>{
    if(document.hidden)return;
    ticks++;
    // Realtime assinado entrega na hora; poll vira rede de segurança
    // a cada ~5min. Sem realtime, fallback de 15s.
    if(state.directChannelStatus==='SUBSCRIBED'&&ticks%20!==0)return;
    pollDirectInbox();
  },15000);
}
async function notifyPendingFriendRequests(){
  if(!state.profile?.id)return;
  const {data,error}=await supabase.from('friendships')
    .select('id,requester_id,created_at')
    .eq('addressee_id',state.profile.id)
    .eq('status','pending')
    .order('created_at',{ascending:false})
    .limit(5);
  if(error||!data?.length)return;
  const newest=data[0];
  const who=await profileById(newest.requester_id);
  const extra=data.length>1?` +${data.length-1} outro${data.length>2?'s':''}`:'';
  socialNotify({
    title:'Pedido de amizade pendente',
    body:`${who?.display_name||'Alguém'} quer entrar na sua lista${extra}. A diplomacia digital exige um clique.`,
    avatar:who?.avatar_url||'',
    kind:'friend',
    target:{type:'profile',id:newest.requester_id},
    action:()=>openPublicProfile(newest.requester_id)
  });
}
window.addEventListener('avesso:open-target',event=>{
  const target=event.detail?.target||event.detail||{};
  if(!target?.type||!target?.id)return;
  if(target.type==='chat')openQuickFriendChat(target.id);
  else if(target.type==='profile')openPublicProfile(target.id);
  else if(target.type==='post')openFeedPostFromNotification(target.id);
  else if(target.type==='story')openStory(target.id);
  else if(target.type==='photo')openAlbumPhotoViewer(target.id);
  else if(target.type==='tab'&&['feed','quiet','sent','plaza','residents','tower','messages','profile','admin'].includes(target.id)){
    document.querySelector(`[data-app-tab="${CSS.escape(target.id)}"]`)?.click();
  }
});

let discoveryReturnFocus=null;
function ensureDiscoveryDialog(){
  let dialog=$('#avesso-discovery-dialog');
  if(dialog)return dialog;
  dialog=document.createElement('dialog');
  dialog.id='avesso-discovery-dialog';
  dialog.className='avesso-discovery-dialog';
  dialog.innerHTML='<button class="discovery-close" type="button" aria-label="Fechar">×</button><div id="avesso-discovery-content"></div>';
  document.body.appendChild(dialog);
  dialog.querySelector('.discovery-close').onclick=()=>closeCompatDialog(dialog);
  dialog.addEventListener('click',e=>{if(e.target===dialog)closeCompatDialog(dialog);});
  dialog.addEventListener('close',()=>{
    const target=discoveryReturnFocus;
    discoveryReturnFocus=null;
    if(target?.isConnected&&typeof target.focus==='function')requestAnimationFrame(()=>target.focus({preventScroll:true}));
  });
  return dialog;
}

function globalSearchHistoryKey(){
  return `avesso_search_history_v1:${state.profile?.id||'anon'}`;
}
function readGlobalSearchHistory(){
  try{
    const rows=JSON.parse(localStorage.getItem(globalSearchHistoryKey())||'[]');
    return Array.isArray(rows)?rows.filter(Boolean).slice(0,7):[];
  }catch{return[];}
}
function rememberGlobalSearch(term){
  const q=String(term||'').trim().slice(0,80);
  if(q.length<2)return;
  try{
    const next=[q,...readGlobalSearchHistory().filter(x=>x.toLowerCase()!==q.toLowerCase())].slice(0,7);
    localStorage.setItem(globalSearchHistoryKey(),JSON.stringify(next));
  }catch{}
}
function globalSearchEmpty(label){
  return `<p class="discovery-empty">${escapeHtml(label)}</p>`;
}
async function openSearchConversation(peerId,messageId){
  if(!peerId)return;
  const dialog=$('#avesso-discovery-dialog');if(dialog?.open)closeCompatDialog(dialog);
  openFriendChat(peerId);
  if(!messageId)return;
  setTimeout(()=>{
    const bubble=document.querySelector(`[data-dm-id="${CSS.escape(String(messageId))}"]`);
    if(bubble){
      bubble.scrollIntoView({behavior:'smooth',block:'center'});
      bubble.classList.add('dm-highlight');
      setTimeout(()=>bubble.classList.remove('dm-highlight'),1500);
    }else toast('Conversa aberta. A mensagem é mais antiga que o trecho carregado.');
  },700);
}
function openSearchPlazaMessage(messageId){
  const dialog=$('#avesso-discovery-dialog');if(dialog?.open)closeCompatDialog(dialog);
  document.querySelector('[data-app-tab="plaza"]')?.click();
  if(!messageId)return;
  setTimeout(()=>{
    const row=document.querySelector(`[data-plaza-message="${CSS.escape(String(messageId))}"]`);
    if(row){
      row.scrollIntoView({behavior:'smooth',block:'center'});
      row.classList.add('discovery-target-highlight');
      setTimeout(()=>row.classList.remove('discovery-target-highlight'),1600);
    }
  },650);
}
function bindGlobalSearchResults(host){
  host.querySelectorAll('[data-discovery-profile]').forEach(b=>b.onclick=()=>{closeCompatDialog(ensureDiscoveryDialog());openPublicProfile(b.dataset.discoveryProfile);});
  host.querySelectorAll('[data-discovery-post]').forEach(b=>b.onclick=()=>{closeCompatDialog(ensureDiscoveryDialog());openFeedPostFromNotification(b.dataset.discoveryPost);});
  host.querySelectorAll('[data-discovery-story]').forEach(b=>b.onclick=()=>{closeCompatDialog(ensureDiscoveryDialog());openStory(b.dataset.discoveryStory);});
  host.querySelectorAll('[data-discovery-photo]').forEach(b=>b.onclick=()=>{closeCompatDialog(ensureDiscoveryDialog());openAlbumPhotoViewer(b.dataset.discoveryPhoto);});
  host.querySelectorAll('[data-discovery-chat]').forEach(b=>openSearchConversation && (b.onclick=()=>openSearchConversation(b.dataset.discoveryChat,b.dataset.discoveryMessage)));
  host.querySelectorAll('[data-discovery-plaza]').forEach(b=>b.onclick=()=>openSearchPlazaMessage(b.dataset.discoveryPlaza));
}
async function runGlobalSearch(term){
  const host=$('#global-search-results');if(!host)return;
  const q=String(term||'').trim().replace(/\s+/g,' ').slice(0,80);
  // Termo literal: curingas/separadores escapados, não removidos — buscar
  // "100%" ou "a_b" acha o texto exato em vez de virar curinga/filtro.
  const orTerm=escapePostgrestOrLike(q);
  const likeTerm=escapeLikePattern(q);
  if(q.length<2){
    host.innerHTML='<p class="discovery-empty">Digite pelo menos 2 caracteres. Adivinhação continua fora do escopo.</p>';
    return;
  }
  host.setAttribute('aria-busy','true');
  host.innerHTML='<div class="discovery-loading">BUSCAR.EXE // procurando em seis cantos da rede...</div>';
  const nowIso=new Date().toISOString();
  const me=state.profile.id;
  const queries=[
    supabase.from('profiles')
      .select('id,display_name,handle,avatar_url,bio,presence_mode,online_until')
      .or(`handle.ilike."%${orTerm}%",display_name.ilike."%${orTerm}%",bio.ilike."%${orTerm}%"`).limit(10),
    supabase.from('feed_attention')
      .select('id,author_id,author_name,author_handle,author_avatar,body,created_at,response_count,visibility')
      .eq('visibility','publico').ilike('body',`%${likeTerm}%`).order('created_at',{ascending:false}).limit(10),
    supabase.from('direct_messages')
      .select('id,sender_id,recipient_id,body,created_at,message_kind,deleted_at')
      .or(`sender_id.eq.${me},recipient_id.eq.${me}`)
      .eq('message_kind','text').is('deleted_at',null).ilike('body',`%${likeTerm}%`)
      .order('created_at',{ascending:false}).limit(10),
    supabase.from('stories')
      .select('id,author_id,body,media_type,created_at,expires_at,visibility')
      .eq('visibility','publico').gt('expires_at',nowIso).ilike('body',`%${likeTerm}%`)
      .order('created_at',{ascending:false}).limit(8),
    supabase.from('profile_photos')
      .select('id,user_id,caption,storage_path,created_at')
      .ilike('caption',`%${likeTerm}%`).order('created_at',{ascending:false}).limit(8),
    supabase.from('plaza_messages')
      .select('id,user_id,character_id,body,created_at')
      .is('character_id',null).ilike('body',`%${likeTerm}%`)
      .order('created_at',{ascending:false}).limit(8)
  ];
  const settled=await Promise.allSettled(queries);
  if(!document.body.contains(host))return;
  const value=i=>settled[i]?.status==='fulfilled'?(settled[i].value?.data||[]):[];
  const failures=settled.filter(x=>x.status==='rejected'||x.value?.error).length;

  const people=value(0).filter(p=>!isPeerBlocked(p.id));
  const posts=value(1).filter(p=>!isPeerBlocked(p.author_id));
  const messages=value(2).filter(m=>!isPeerBlocked(m.sender_id)&&!isPeerBlocked(m.recipient_id));
  const stories=value(3).filter(row=>!isPeerBlocked(row.author_id));
  const photos=value(4).filter(row=>!isPeerBlocked(row.user_id));
  const plaza=value(5).filter(row=>!isPeerBlocked(row.user_id));

  const profileIds=[
    ...people.map(x=>x.id),
    ...messages.flatMap(x=>[x.sender_id,x.recipient_id]),
    ...stories.map(x=>x.author_id),
    ...photos.map(x=>x.user_id),
    ...plaza.map(x=>x.user_id)
  ].filter(Boolean);
  const profiles=await liteProfilesByIds(profileIds);
  rememberGlobalSearch(q);

  const peopleHtml=people.map(p=>`
    <button type="button" class="discovery-person" data-discovery-profile="${p.id}">
      <span class="mini-avatar">${avatarHtml(p.avatar_url,p.display_name)}</span>
      <span><b>${identityNameHtml(p.id,p.display_name)}</b><small>@${escapeHtml(p.handle)}${p.bio?' · '+escapeHtml(p.bio.slice(0,70)):''}</small></span>
    </button>`).join('')||globalSearchEmpty('Nenhuma pessoa encontrada.');

  const postsHtml=posts.map(p=>`
    <button type="button" class="discovery-post" data-discovery-post="${p.id}">
      <span><b>${escapeHtml(p.author_name||'alguém')} · @${escapeHtml(p.author_handle||'...')}</b><small>${ago(p.created_at)} · ${p.response_count||0} respostas</small></span>
      <p>${escapeHtml(String(p.body||'').slice(0,180))}</p>
    </button>`).join('')||globalSearchEmpty('Nenhuma publicação encontrou coragem para aparecer.');

  const messagesHtml=messages.map(m=>{
    const peerId=m.sender_id===me?m.recipient_id:m.sender_id;
    const p=profiles[peerId]||{};
    return `<button type="button" class="discovery-result-row" data-discovery-chat="${peerId}" data-discovery-message="${m.id}">
      <i>↔</i><span><b>${escapeHtml(p.display_name||p.handle||'conversa')} · @${escapeHtml(p.handle||'...')}</b><small>${ago(m.created_at)}</small><p>${escapeHtml(String(m.body||'').slice(0,150))}</p></span>
    </button>`;
  }).join('')||globalSearchEmpty('Nada encontrado nas suas conversas.');

  const storiesHtml=stories.map(row=>{
    const p=profiles[row.author_id]||{};
    return `<button type="button" class="discovery-result-row" data-discovery-story="${row.id}">
      <i>◫</i><span><b>${escapeHtml(p.display_name||p.handle||'story')} · @${escapeHtml(p.handle||'...')}</b><small>${ago(row.created_at)} · expira em ${storyTimeLeft(row.expires_at)}</small><p>${escapeHtml(String(row.body||'Story com mídia').slice(0,150))}</p></span>
    </button>`;
  }).join('')||globalSearchEmpty('Nenhum Story público ativo com esse texto.');

  const photosHtml=photos.map(row=>{
    const p=profiles[row.user_id]||{};
    return `<button type="button" class="discovery-result-row discovery-photo-result" data-discovery-photo="${row.id}">
      <span class="discovery-photo-thumb"><img src="${escapeAttr(publicAlbumUrl(row.storage_path))}" alt="" loading="lazy" decoding="async"></span>
      <span><b>${escapeHtml(p.display_name||p.handle||'álbum')} · @${escapeHtml(p.handle||'...')}</b><small>${ago(row.created_at)}</small><p>${escapeHtml(String(row.caption||'foto sem legenda').slice(0,150))}</p></span>
    </button>`;
  }).join('')||globalSearchEmpty('Nenhuma foto com essa legenda.');

  const plazaHtml=plaza.map(row=>{
    const p=profiles[row.user_id]||{};
    return `<button type="button" class="discovery-result-row" data-discovery-plaza="${row.id}">
      <i>⌂</i><span><b>${escapeHtml(p.display_name||p.handle||'Praça Central')} · @${escapeHtml(p.handle||'...')}</b><small>${ago(row.created_at)}</small><p>${escapeHtml(String(row.body||'').slice(0,150))}</p></span>
    </button>`;
  }).join('')||globalSearchEmpty('Nada parecido apareceu na Praça.');

  const total=people.length+posts.length+messages.length+stories.length+photos.length+plaza.length;
  host.innerHTML=`
    <div class="global-search-summary"><b>${total}</b> <span>resultado${total===1?'':'s'} em até 6 áreas</span>${failures?'<em>'+failures+' fonte(s) indisponível(is)</em>':''}</div>
    <div class="global-search-groups">
      <section class="discovery-group"><h3>PESSOAS <b>${people.length}</b></h3><div class="discovery-people">${peopleHtml}</div></section>
      <section class="discovery-group"><h3>PUBLICAÇÕES <b>${posts.length}</b></h3><div class="discovery-posts">${postsHtml}</div></section>
      <section class="discovery-group"><h3>CONVERSAS <b>${messages.length}</b></h3><div class="discovery-result-list">${messagesHtml}</div></section>
      <section class="discovery-group"><h3>STORIES <b>${stories.length}</b></h3><div class="discovery-result-list">${storiesHtml}</div></section>
      <section class="discovery-group"><h3>FOTOS <b>${photos.length}</b></h3><div class="discovery-result-list">${photosHtml}</div></section>
      <section class="discovery-group"><h3>PRAÇA <b>${plaza.length}</b></h3><div class="discovery-result-list">${plazaHtml}</div></section>
    </div>`;
  host.setAttribute('aria-busy','false');
  bindGlobalSearchResults(host);
}

function globalSearchFocusableResults(){
  const host=$('#global-search-results');
  if(!host)return[];
  return [...host.querySelectorAll('button:not([disabled])')].filter(button=>button.offsetParent!==null);
}
function moveGlobalSearchFocus(direction=1){
  const rows=globalSearchFocusableResults();
  if(!rows.length)return false;
  const active=document.activeElement;
  const index=rows.indexOf(active);
  const next=index<0?(direction>0?0:rows.length-1):(index+direction+rows.length)%rows.length;
  rows[next]?.focus({preventScroll:false});
  return true;
}
function bindGlobalSearchKeyboard(dialog,input){
  if(!dialog||!input)return;
  dialog.onkeydown=e=>{
    if(e.key==='ArrowDown'){
      const active=document.activeElement;
      if(active===input||active?.closest?.('#global-search-results')){
        e.preventDefault();
        moveGlobalSearchFocus(1);
      }
    }else if(e.key==='ArrowUp'){
      const active=document.activeElement;
      if(active===input||active?.closest?.('#global-search-results')){
        e.preventDefault();
        if(active===input){
          moveGlobalSearchFocus(-1);
        }else{
          const rows=globalSearchFocusableResults();
          if(rows[0]===active)input.focus();
          else moveGlobalSearchFocus(-1);
        }
      }
    }else if(e.key==='/'&&document.activeElement!==input&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'')){
      e.preventDefault();input.focus();
    }
  };
}

function openGlobalSearch(event={}){
  if(!state.profile)return;
  discoveryReturnFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const initialQuery=String(event?.detail?.query||'').trim().slice(0,80);
  const dialog=ensureDiscoveryDialog();
  const host=$('#avesso-discovery-content');
  const history=readGlobalSearchHistory();
  host.innerHTML=`<header class="discovery-head"><span>BUSCAR.EXE // UNIVERSAL</span><h2>Procure pela rede inteira</h2><p>Pessoas, posts, conversas, Stories, fotos e Praça. Use ↑/↓ para percorrer resultados e Enter para abrir.</p></header>
    <label class="global-search-box" for="global-search-input"><span aria-hidden="true">⌕</span><input id="global-search-input" type="search" autocomplete="off" spellcheck="false" aria-label="Pesquisar no AVESSO" aria-describedby="global-search-help" placeholder="nome, @, texto, legenda ou conversa"><button type="button" id="global-search-clear" aria-label="Limpar busca">×</button></label>
    <small id="global-search-help" class="sr-only">Digite pelo menos dois caracteres. Use as setas para navegar pelos resultados, Enter para abrir e Escape para limpar a busca.</small>
    <div class="global-search-history ${history.length?'':'hidden'}" aria-label="Buscas recentes"><small>RECENTES</small><div>${history.map(item=>`<button type="button" data-search-history="${escapeAttr(item)}">${escapeHtml(item)}</button>`).join('')}</div></div>
    <div id="global-search-results" role="status" aria-live="polite"><p class="discovery-empty">A busca começa quando você digitar.</p></div>`;
  let timer=null;
  const input=$('#global-search-input');
  bindGlobalSearchKeyboard(dialog,input);
  if(initialQuery)input.value=initialQuery;
  input.oninput=e=>{clearTimeout(timer);timer=setTimeout(()=>runGlobalSearch(e.target.value),240);};
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);runGlobalSearch(input.value);}
    if(e.key==='Escape'&&input.value){e.preventDefault();input.value='';runGlobalSearch('');}
  };
  $('#global-search-clear').onclick=()=>{input.value='';runGlobalSearch('');input.focus();};
  host.querySelectorAll('[data-search-history]').forEach(button=>button.onclick=()=>{
    input.value=button.dataset.searchHistory||'';
    runGlobalSearch(input.value);
    input.focus();
  });
  if(initialQuery.length>=2)runGlobalSearch(initialQuery);
  if(!dialog.open)openCompatDialog(dialog);
  dialog.setAttribute('aria-label','Busca universal do AVESSO');
  setTimeout(()=>input.focus(),40);
}
async function openNowSurface(){
  if(!state.profile)return;
  discoveryReturnFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const dialog=ensureDiscoveryDialog();
  const host=$('#avesso-discovery-content');
  host.innerHTML='<div class="discovery-loading">AGORA.EXE // olhando o que realmente está acontecendo...</div>';
  if(!dialog.open)openCompatDialog(dialog);
  const since2h=new Date(Date.now()-2*60*60*1000).toISOString();
  const since1h=new Date(Date.now()-60*60*1000).toISOString();
  const nowIso=new Date().toISOString();
  const [onlineRes,postsRes,plazaRes]=await Promise.all([
    supabase.from('profiles').select('id,display_name,handle,avatar_url,presence_mode,online_until,status_message').neq('presence_mode','invisible').gt('online_until',nowIso).order('online_until',{ascending:false}).limit(16),
    supabase.from('feed_attention').select('id,author_id,author_name,author_handle,author_avatar,body,created_at,response_count,visibility').eq('visibility','publico').gt('created_at',since2h).order('created_at',{ascending:false}).limit(14),
    supabase.from('plaza_messages').select('id,user_id,body,created_at,message_kind').gt('created_at',since1h).order('created_at',{ascending:false}).limit(12)
  ]);
  const online=(onlineRes.data||[]).filter(p=>!isPeerBlocked(p.id));
  const posts=(postsRes.data||[]).filter(p=>!isPeerBlocked(p.author_id));
  const plaza=plazaRes.data||[];
  const plazaIds=[...new Set(plaza.map(x=>x.user_id).filter(Boolean))];
  let plazaProfiles={};
  if(plazaIds.length){const {data}=await supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',plazaIds);plazaProfiles=Object.fromEntries((data||[]).map(p=>[p.id,p]));}
  host.innerHTML=`<header class="discovery-head"><span>AGORA.EXE // AO VIVO</span><h2>O que está acontecendo</h2><p>Atividade recente sem placar de popularidade.</p></header><section class="discovery-group now-online"><h3>ONLINE AGORA <b>${online.length}</b></h3><div class="now-online-strip">${online.map(p=>`<button type="button" data-discovery-profile="${p.id}"><span class="mini-avatar">${avatarHtml(p.avatar_url,p.display_name)}</span><b>${escapeHtml(p.display_name)}</b><small>@${escapeHtml(p.handle)}</small></button>`).join('')||'<p class="discovery-empty">Silêncio digital. Raro.</p>'}</div></section><section class="discovery-group"><h3>FEED // ÚLTIMAS 2H</h3><div class="now-stream">${posts.map(p=>`<button type="button" data-discovery-post="${p.id}"><i>◒</i><span><b>${escapeHtml(p.author_name||'alguém')} publicou</b><small>${ago(p.created_at)}</small><p>${escapeHtml(String(p.body||'').slice(0,140))}</p></span></button>`).join('')||'<p class="discovery-empty">O feed resolveu contemplar o teto.</p>'}</div></section><section class="discovery-group"><h3>PRAÇA // ÚLTIMA HORA</h3><div class="now-stream">${plaza.map(row=>{const p=plazaProfiles[row.user_id]||{};return `<button type="button" data-open-plaza-now="1"><i>⌂</i><span><b>${escapeHtml(p.display_name||'Praça Central')}</b><small>${ago(row.created_at)}</small><p>${escapeHtml(String(row.body||'').slice(0,140))}</p></span></button>`}).join('')||'<p class="discovery-empty">Ninguém gritando na praça. Suspeito.</p>'}</div></section>`;
  host.querySelectorAll('[data-discovery-profile]').forEach(b=>b.onclick=()=>{closeCompatDialog(dialog);openPublicProfile(b.dataset.discoveryProfile);});
  host.querySelectorAll('[data-discovery-post]').forEach(b=>b.onclick=()=>{closeCompatDialog(dialog);openFeedPostFromNotification(b.dataset.discoveryPost);});
  host.querySelectorAll('[data-open-plaza-now]').forEach(b=>b.onclick=()=>{closeCompatDialog(dialog);document.querySelector('[data-app-tab="plaza"]')?.click();});
}
async function openHealthSurface(){
  if(!state.isAdmin)return toast('Saúde do sistema é território administrativo.');
  const dialog=ensureDiscoveryDialog();
  const host=$('#avesso-discovery-content');
  host.innerHTML='<div class="discovery-loading">HEALTH.EXE // perguntando aos servidores se eles ainda respiram...</div>';
  if(!dialog.open)openCompatDialog(dialog);
  const started=performance.now();
  const {data,error}=await supabase.rpc('avesso_health_snapshot');
  const latency=Math.round(performance.now()-started);
  if(error){host.innerHTML='<div class="discovery-empty">Não consegui montar o diagnóstico. O médico também caiu.</div>';return;}
  const errors=Array.isArray(data?.latest_client_errors)?data.latest_client_errors:[];
  const status=latency<500?'OK':latency<1200?'LENTO':'ATENÇÃO';
  host.innerHTML=`<header class="discovery-head"><span>HEALTH.EXE // ADMIN</span><h2>Saúde do AVESSO</h2><p>Uma visão pequena, mas melhor que descobrir falhas por print.</p></header>
    <section class="health-grid">
      <article><span>API</span><b>${status}</b><small>${latency} ms</small></article>
      <article><span>USUÁRIOS</span><b>${Number(data?.profiles||0)}</b><small>perfis</small></article>
      <article><span>FEED</span><b>${Number(data?.posts||0)}</b><small>posts</small></article>
      <article><span>CHAT</span><b>${Number(data?.messages||0)}</b><small>mensagens</small></article>
      <article><span>PUSH</span><b>${Number(data?.push_subscriptions||0)}</b><small>assinaturas</small></article>
      <article><span>ERROS 24H</span><b>${Number(data?.client_errors_24h||0)}</b><small>${Number(data?.client_errors_1h||0)} na última hora</small></article>
    </section>
    <section class="discovery-group"><h3>ÚLTIMOS ERROS</h3><div class="health-error-list">${errors.map(row=>`<article><b>${escapeHtml(row.message||'erro')}</b><small>${escapeHtml(row.route||row.source||'web')} · ${ago(row.created_at)}</small></article>`).join('')||'<p class="discovery-empty">Nenhum erro registrado. Isso é permitido.</p>'}</div></section>`;
}
window.addEventListener('avesso:open-search',openGlobalSearch);
window.addEventListener('avesso:open-now',openNowSurface);
window.addEventListener('avesso:open-health',openHealthSurface);
window.addEventListener('avesso:desktop-summary-request',async()=>{
  if(!state.profile)return;
  const nowIso=new Date().toISOString();
  const since=new Date(Date.now()-2*60*60*1000).toISOString();
  try{
    const [onlineRes,postsRes,unreadRes,pendingRes,plazaRes,storiesRes]=await Promise.all([
      supabase.from('profiles').select('id,display_name,handle,avatar_url,online_until,presence_mode').neq('presence_mode','invisible').gt('online_until',nowIso).limit(24),
      supabase.from('feed_attention').select('id,author_id,author_name,author_handle,body,created_at,response_count,visibility').eq('visibility','publico').gt('created_at',since).order('created_at',{ascending:false}).limit(4),
      supabase.from('direct_messages').select('id',{count:'exact',head:true}).eq('recipient_id',state.profile.id).is('read_at',null),
      supabase.from('friendships').select('id',{count:'exact',head:true}).eq('addressee_id',state.profile.id).eq('status','pending'),
      supabase.from('plaza_messages').select('id,user_id,body,created_at,message_kind').gt('created_at',since).order('created_at',{ascending:false}).limit(4),
      supabase.from('stories').select('id,author_id,body,created_at,expires_at,visibility').eq('visibility','publico').gt('expires_at',nowIso).order('created_at',{ascending:false}).limit(6)
    ]);
    const online=(onlineRes.data||[]).filter(p=>p.id!==state.profile.id&&!isPeerBlocked(p.id));
    const posts=(postsRes.data||[]).filter(p=>!isPeerBlocked(p.author_id));
    const plaza=(plazaRes.data||[]).filter(p=>!isPeerBlocked(p.user_id));
    const stories=(storiesRes.data||[]).filter(p=>p.author_id!==state.profile.id&&!isPeerBlocked(p.author_id));
    window.dispatchEvent(new CustomEvent('avesso:desktop-summary',{detail:{
      online,posts,plaza,stories,
      unread:Number(unreadRes.count||0),pending:Number(pendingRes.count||0),at:Date.now()
    }}));
  }catch(error){console.error('desktop summary',error);}
});
async function openFeedPostFromNotification(postId){
  document.querySelector('[data-app-tab="feed"]')?.click();
  setTimeout(()=>document.querySelector(`[data-post-card="${CSS.escape(String(postId))}"]`)?.scrollIntoView({behavior:'smooth',block:'center'}),520);
}
async function notifyPostInteraction(row,kind){
  if(!row||!state.profile?.id)return;
  const actorId=kind==='reaction'?row.user_id:row.author_id;
  const postId=row.post_id;
  if(!actorId||actorId===state.profile.id||!postId)return;
  const {data:post}=await supabase.from('posts').select('id,author_id').eq('id',postId).maybeSingle();
  if(!post||post.author_id!==state.profile.id)return;
  const actor=await profileById(actorId);
  const title=kind==='reaction'?'Reação na sua publicação':'Resposta na sua publicação';
  const body=kind==='reaction'
    ?`${actor?.display_name||'Alguém'} reagiu ao que você publicou.`
    :`${actor?.display_name||'Alguém'} respondeu: ${String(row.body||'').slice(0,90)}`;
  socialNotify({
    title,body,avatar:actor?.avatar_url||'',kind:'interaction',
    target:{type:'post',id:postId},
    action:()=>openFeedPostFromNotification(postId)
  });
}
async function notifyPhotoInteraction(row,kind){
  if(!row||!state.profile?.id)return;
  const actorId=row.user_id;
  const photoId=row.photo_id;
  if(!actorId||actorId===state.profile.id||!photoId)return;
  const {data:photo}=await supabase.from('profile_photos').select('id,user_id').eq('id',photoId).maybeSingle();
  if(!photo||photo.user_id!==state.profile.id)return;
  const actor=await profileById(actorId);
  socialNotify({
    title:kind==='reaction'?'Reação no seu álbum':'Comentário no seu álbum',
    body:kind==='reaction'
      ?`${actor?.display_name||'Alguém'} reagiu a uma foto do seu Canto.`
      :`${actor?.display_name||'Alguém'} comentou: ${String(row.body||'').slice(0,90)}`,
    avatar:actor?.avatar_url||'',
    kind:'photo',
    target:{type:'photo',id:photoId},
    action:()=>openAlbumPhotoViewer(photoId)
  });
}

function renderTypingIndicator(active=false,peerId=null){
  const el=$('#dm-typing');
  if(!el)return;
  const show=Boolean(active&&peerId&&peerId===state.directPeerId&&state.chatWindowOpen&&!state.chatWindowMinimized);
  el.classList.toggle('hidden',!show);
  if(show)el.textContent='digitando...';
}
function sendTypingState(typing){
  if(!state.directChannel||state.directChannelStatus!=='SUBSCRIBED'||!state.profile?.id||!state.directPeerId)return;
  state.directChannel.send({
    type:'broadcast',
    event:'typing',
    payload:{sender_id:state.profile.id,recipient_id:state.directPeerId,typing:Boolean(typing)}
  }).catch(()=>{});
}
function bindTypingIndicator(){
  const input=$('#dm-input');if(!input)return;
  input.addEventListener('input',()=>{
    sendTypingState(Boolean(input.value.trim()));
    clearTimeout(state.typingTimer);
    state.typingTimer=setTimeout(()=>sendTypingState(false),1200);
  });
  input.addEventListener('blur',()=>sendTypingState(false));
}

function startDirectRealtime(){
  if(state.directChannel||!state.profile?.id)return;
  const me=state.profile.id;
  if(!state.directWatchStartedAt)state.directWatchStartedAt=new Date(Date.now()-1500).toISOString();
  startDirectFallbackPoll();
  const channel=supabase.channel(`avesso-social-${me}-${Date.now()}`)
    .on('broadcast',{event:'typing'},message=>{
      const p=message?.payload||{};
      if(p.recipient_id!==me||p.sender_id!==state.directPeerId)return;
      state.typingPeerId=p.typing?p.sender_id:null;
      renderTypingIndicator(Boolean(p.typing),p.sender_id);
    })
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'direct_messages',filter:`recipient_id=eq.${me}`},payload=>receiveIncomingDirectMessage(payload.new||{}, {source:'realtime'}))
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'direct_messages',filter:`recipient_id=eq.${me}`},payload=>handleDirectMessageMutation(payload.new||{}))
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'direct_messages',filter:`sender_id=eq.${me}`},payload=>handleDirectMessageMutation(payload.new||{}))
    .on('postgres_changes',{event:'*',schema:'public',table:'direct_message_reactions'},payload=>{
      const messageId=payload.new?.message_id||payload.old?.message_id;
      if(messageId&&state.chatWindowOpen)refreshDirectMessageBubble(messageId);
    })
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'friendships'},async payload=>{
      const f=payload.new||{};
      if(f.addressee_id!==me||f.status!=='pending')return;
      const who=await profileById(f.requester_id);
      socialNotify({title:'Pedido de amizade',body:`${who?.display_name||'Alguém'} quer entrar na sua lista. O protocolo social ressuscitou.`,avatar:who?.avatar_url||'',kind:'friend',target:{type:'profile',id:f.requester_id},action:()=>openPublicProfile(f.requester_id)});
      if(state.tab==='profile')loadFriendPanel();
    })
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'friendships'},async payload=>{
      const f=payload.new||{};
      if(f.status==='accepted'&&f.requester_id===me){
        const who=await profileById(f.addressee_id);
        if(who)state.friendPresence[who.id]=cachedPresenceEntry(who);
        renderOnlineFriendsDock();
        socialNotify({title:'Amizade aceita',body:`${who?.display_name||'Alguém'} aceitou. Nenhum contador público foi ferido.`,avatar:who?.avatar_url||'',kind:'friend',target:{type:'chat',id:f.addressee_id},action:()=>openFriendChat(f.addressee_id)});
      }
      if(state.tab==='messages')scheduleMessagesRefresh();
      if(state.tab==='profile')loadFriendPanel();
    })
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'profiles'},payload=>{
      const p=payload.new||{};
      primeProfileLookup(p);
      if(p.id!==me)noteFriendPresence(p);
      if(p.id===me){
        state.profile={...state.profile,...p};
        refreshOwnNowPlayingPreview();
        updateOwnListeningInChat();
      }
      if(state.tab==='messages')scheduleMessagesRefresh();
      if(state.chatWindowOpen&&state.directPeerId===p.id)updateChatPeerHeader(p);
      if(state.tab==='public_profile'&&state.publicProfileId===p.id){
        const host=$('#public-now-playing');
        if(host)host.innerHTML=nowPlayingHtml(p);
      }
    })
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'post_reactions'},payload=>notifyPostInteraction(payload.new||{},'reaction'))
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'responses'},payload=>notifyPostInteraction(payload.new||{},'reply'))
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'photo_reactions'},payload=>notifyPhotoInteraction(payload.new||{},'reaction'))
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'photo_comments'},payload=>notifyPhotoInteraction(payload.new||{},'comment'))
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'guestbook_entries'},async payload=>{
      const row=payload.new||{};
      if(row.profile_id!==me||row.author_id===me)return;
      const author=await profileById(row.author_id);
      socialNotify({
        title:'Novo recado no seu Canto',
        body:`${author?.display_name||'Alguém'} escreveu na sua parede. A internet de 2007 foi restaurada com sucesso.`,
        avatar:author?.avatar_url||'',
        kind:'guestbook',
        target:{type:'profile',id:row.author_id},
        action:()=>openPublicProfile(row.author_id)
      });
      if(state.tab==='profile')loadGuestbook(me,'#profile-guestbook');
    });
  state.directChannel=channel;
  channel.subscribe(status=>{
    if(state.directChannel!==channel)return;
    state.directChannelStatus=status;
    if(status==='SUBSCRIBED'){
      if(navigator.onLine)setConnectionHealth('online','','direct');
      pollDirectInbox();
    }
    if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)){
      if(navigator.onLine&&status!=='CLOSED')setConnectionHealth('reconnecting','','direct');
      scheduleDirectReconnect();
    }
  });
}

function directCacheKey(peerId){
  return `avesso_chat_cache_v1:${state.profile?.id||'anon'}:${peerId}`;
}
function saveDirectCache(peerId,rows){
  try{
    const clean=(rows||[]).slice(-80).map(row=>({...row,attachment_url:row.attachment_url||''}));
    localStorage.setItem(directCacheKey(peerId),JSON.stringify({savedAt:Date.now(),rows:clean}));
  }catch{}
}
function readDirectCache(peerId){
  try{
    const payload=JSON.parse(localStorage.getItem(directCacheKey(peerId))||'null');
    if(!payload?.rows||Date.now()-Number(payload.savedAt||0)>7*24*60*60*1000)return[];
    return payload.rows;
  }catch{return[];}
}
async function loadDirectConversation(peerId,{markRead=true}={}){
  if(!peerId)return[];
  const me=state.profile.id;
  const pageSize=80;
  const {data,error}=await supabase.from('direct_messages').select('*')
    .or(`and(sender_id.eq.${me},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${me})`)
    .order('created_at',{ascending:false}).limit(pageSize+1);
  if(error){
    const cached=readDirectCache(peerId);
    if(cached.length)toast('MODO OFFLINE // mostrando as últimas mensagens salvas neste aparelho.');
    return cached;
  }
  if(markRead){
    const readNow=new Date().toISOString();
    await supabase.from('direct_messages').update({read_at:readNow,delivered_at:readNow})
      .eq('sender_id',peerId).eq('recipient_id',me).is('read_at',null);
  }
  const raw=(data||[]);
  state.directHistoryHasMore=raw.length>pageSize;
  const page=raw.slice(0,pageSize);
  state.directHistoryCursor=page.length?page[page.length-1].created_at:null;
  const rows=page.slice().reverse();
  rows.forEach(m=>{if(m.recipient_id===me)rememberDirectMessage(m.id);});
  const hydrated=await hydrateDirectMessages(rows);
  saveDirectCache(peerId,hydrated);
  return hydrated;
}
async function loadMoreDirectHistory(){
  if(!state.directPeerId||!state.directHistoryHasMore||!state.directHistoryCursor)return;
  const button=$('#dm-load-older');if(button){button.disabled=true;button.textContent='buscando...';}
  const me=state.profile.id,peerId=state.directPeerId,pageSize=80;
  const {data,error}=await supabase.from('direct_messages').select('*')
    .or(`and(sender_id.eq.${me},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${me})`)
    .lt('created_at',state.directHistoryCursor)
    .order('created_at',{ascending:false}).limit(pageSize+1);
  if(error){if(button){button.disabled=false;button.textContent='carregar antigas';}return toast('O arquivo morto não abriu.');}
  const raw=data||[];
  state.directHistoryHasMore=raw.length>pageSize;
  const page=raw.slice(0,pageSize);
  if(page.length)state.directHistoryCursor=page[page.length-1].created_at;
  const hydrated=await hydrateDirectMessages(page.slice().reverse());
  const log=$('#dm-log');if(!log)return;
  const previousHeight=log.scrollHeight;
  const anchor=log.querySelector('#dm-load-older');
  if(anchor)anchor.remove();
  log.insertAdjacentHTML('afterbegin',dmConversationHtml(hydrated));
  if(state.directHistoryHasMore){
    log.insertAdjacentHTML('afterbegin','<button id="dm-load-older" class="dm-load-older" type="button">carregar antigas</button>');
    $('#dm-load-older').onclick=loadMoreDirectHistory;
  }
  log.scrollTop=log.scrollHeight-previousHeight;
  bindDirectMessageActions(log);
}

async function directMessageForRefresh(messageId){
  const {data,error}=await supabase.from('direct_messages').select('*').eq('id',messageId).maybeSingle();
  if(error||!data)return null;
  return (await hydrateDirectMessages([data]))[0]||null;
}
async function refreshDirectMessageBubble(messageId){
  if(!messageId||!state.chatWindowOpen)return;
  const log=$('#dm-log');if(!log)return;
  const row=await directMessageForRefresh(messageId);
  const old=log.querySelector(`[data-dm-id="${CSS.escape(String(messageId))}"]`);
  if(!row){old?.remove();return;}
  if(old){
    old.outerHTML=dmMessageHtml(row);
    repairLegacyVoicePlayers(log);
    bindDirectMessageActions(log);
  }
}
function dmDayKey(value){
  try{return new Date(value).toLocaleDateString('pt-BR',{year:'numeric',month:'2-digit',day:'2-digit'});}catch{return'';}
}
function dmConversationHtml(rows=[]){
  let lastDay='';
  return rows.map(row=>{
    const day=dmDayKey(row.created_at);
    const separator=day&&day!==lastDay?`<div class="dm-date-separator"><span>${day}</span></div>`:'';
    lastDay=day||lastDay;
    return separator+dmMessageHtml(row);
  }).join('');
}
function dmMessageHtml(m){
  const mine=m.sender_id===state.profile.id;
  const messageId=escapeAttr(String(m.id||`local-${Date.now()}`));
  if(m.message_kind==='attention')return `<article class="dm-attention-event" data-dm-id="${messageId}">⚡ ${escapeHtml(m.body||'CHAMAR ATENÇÃO')} <small>${ago(m.created_at)}</small></article>`;
  if(m.message_kind==='deleted'||m.deleted_at)return `<article class="dm-bubble ${mine?'mine':'theirs'} deleted" data-dm-id="${messageId}"><p class="dm-message-deleted">◌ mensagem apagada</p><small class="dm-message-time">${ago(m.created_at)}</small></article>`;
  const voiceDuration=m.message_kind==='audio'?String(m.body||'').match(/(\d+)s/)?.[1]:null;
  const attachment=m.attachment_url?(m.message_kind==='image'
    ?`<a class="dm-image-link" href="${escapeAttr(m.attachment_url)}" target="_blank" rel="noopener"><img src="${escapeAttr(m.attachment_url)}" alt="${escapeAttr(m.attachment_name||'imagem')}" loading="lazy" decoding="async"></a>`
    :m.message_kind==='audio'
      ?`<div class="dm-audio-card"><div class="dm-audio-head"><span>VOICE.MSG</span><small>${voiceDuration?`${voiceDuration}s`:'áudio'}</small></div><audio class="dm-voice-audio" data-voice-type="${escapeAttr(m.attachment_type||'')}" controls preload="metadata"><source src="${escapeAttr(m.attachment_url)}" type="${escapeAttr(m.attachment_type||'audio/wav')}">Seu navegador recusou este áudio.</audio><a class="dm-audio-open" href="${escapeAttr(m.attachment_url)}" target="_blank" rel="noopener">abrir áudio</a></div>`
      :`<a class="dm-file-card" href="${escapeAttr(m.attachment_url)}" target="_blank" rel="noopener"><span>▤</span><b>${escapeHtml(m.attachment_name||'arquivo')}</b><small>${m.attachment_size?Math.ceil(m.attachment_size/1024)+' KB':''}</small></a>`):'';
  const bodyText=String(m.body||'');
  const bodyHtml=m.message_kind==='audio'?'':(bodyText&&(!m.attachment_path||bodyText!==m.attachment_name)?`<p class="dm-message-body">${renderEmoticonText(bodyText)}</p>`:'');
  const reply=m.reply_to;
  const replyHtml=reply?`<button type="button" class="dm-reply-preview" data-dm-jump="${escapeAttr(reply.id)}"><span>↩ resposta</span><b>${reply.deleted_at?'mensagem apagada':escapeHtml(String(reply.body||reply.message_kind||'mensagem').slice(0,90))}</b></button>`:'';
  const grouped={};
  (m.reactions||[]).forEach(r=>{const key=String(r.reaction||'');if(key)(grouped[key]??=[]).push(r);});
  const reactionSummary=Object.entries(grouped).map(([reaction,rows])=>`<button type="button" class="dm-reaction-chip ${rows.some(r=>r.user_id===state.profile.id)?'active':''}" data-dm-react="${messageId}" data-reaction="${escapeAttr(reaction)}">${escapeHtml(reaction)} <b>${rows.length}</b></button>`).join('');
  const receipt=mine?(m.read_at?'✓✓ lida':m.delivered_at?'✓✓ entregue':'✓ enviada'):'';
  const edited=m.edited_at?' · editada':'';
  const ownerActions=mine?`<button type="button" data-dm-edit="${messageId}" title="Editar">✎</button><button type="button" data-dm-delete="${messageId}" class="danger" title="Apagar">×</button>`:'';
  const actions=`<div class="dm-bubble-actions"><button type="button" data-dm-reply="${messageId}" title="Responder">↩</button><button type="button" data-dm-react-menu="${messageId}" title="Reagir">☺</button>${ownerActions}</div><div class="dm-quick-reactions hidden" data-dm-react-palette="${messageId}">${['♥','😂','👀','⚡','✓','🙃'].map(r=>`<button type="button" data-dm-react="${messageId}" data-reaction="${r}">${r}</button>`).join('')}</div>`;
  return `<article class="dm-bubble ${mine?'mine':'theirs'}" data-dm-id="${messageId}" data-dm-mine="${mine?'1':'0'}" data-dm-text="${escapeAttr(bodyText.toLowerCase())}">${actions}${replyHtml}${bodyHtml}${attachment}${reactionSummary?`<div class="dm-reaction-summary">${reactionSummary}</div>`:''}<small class="dm-message-time">${ago(m.created_at)}${edited}${receipt?` · ${receipt}`:''}</small></article>`;
}
function renderDmReplyComposer(){
  let host=$('#dm-replying-to');
  if(!host)return;
  const context=state.editingMessage||state.replyingTo;
  if(!context){host.classList.add('hidden');host.innerHTML='';return;}
  const editing=Boolean(state.editingMessage);
  host.classList.remove('hidden');
  host.innerHTML=`<div><span>${editing?'✎ editando mensagem':'↩ respondendo'}</span><b>${escapeHtml(String(context.body||context.message_kind||'mensagem').slice(0,120))}</b></div><button type="button" id="dm-cancel-reply" aria-label="Cancelar">×</button>`;
  $('#dm-cancel-reply').onclick=()=>{
    state.replyingTo=null;state.editingMessage=null;
    const input=$('#dm-input');if(input&&editing)input.value='';
    renderDmReplyComposer();syncDmComposerAction();
  };
}
async function toggleDirectMessageReaction(messageId,reaction){
  if(!messageId||!reaction)return;
  const {data:existing}=await supabase.from('direct_message_reactions').select('reaction').eq('message_id',messageId).eq('user_id',state.profile.id).maybeSingle();
  const result=existing?.reaction===reaction
    ?await supabase.from('direct_message_reactions').delete().eq('message_id',messageId).eq('user_id',state.profile.id)
    :await supabase.from('direct_message_reactions').upsert({message_id:messageId,user_id:state.profile.id,reaction,updated_at:new Date().toISOString()},{onConflict:'message_id,user_id'});
  if(result.error)return rateLimitToast(result.error,'A reação não atravessou a conversa.');
  refreshDirectMessageBubble(messageId);
}
function bindDirectMessageActions(root=document){
  root.querySelectorAll?.('[data-dm-reply]').forEach(button=>{
    button.onclick=async e=>{
      e.stopPropagation();
      const row=await directMessageForRefresh(button.dataset.dmReply);
      if(!row)return;
      state.replyingTo=row;
      renderDmReplyComposer();
      $('#dm-input')?.focus();
    };
  });
  root.querySelectorAll?.('[data-dm-react-menu]').forEach(button=>button.onclick=e=>{
    e.stopPropagation();
    root.querySelectorAll?.('.dm-quick-reactions').forEach(x=>{if(x.dataset.dmReactPalette!==button.dataset.dmReactMenu)x.classList.add('hidden');});
    root.querySelector?.(`[data-dm-react-palette="${CSS.escape(button.dataset.dmReactMenu)}"]`)?.classList.toggle('hidden');
  });
  root.querySelectorAll?.('[data-dm-react]').forEach(button=>button.onclick=e=>{
    e.stopPropagation();
    toggleDirectMessageReaction(button.dataset.dmReact,button.dataset.reaction);
  });
  root.querySelectorAll?.('[data-dm-jump]').forEach(button=>button.onclick=()=>{
    const target=root.querySelector?.(`[data-dm-id="${CSS.escape(button.dataset.dmJump)}"]`);
    if(target){target.scrollIntoView({behavior:'smooth',block:'center'});target.classList.add('dm-highlight');setTimeout(()=>target.classList.remove('dm-highlight'),1200);}
    else toast('Essa mensagem é mais antiga. Carregue o histórico acima.');
  });
  root.querySelectorAll?.('[data-dm-edit]').forEach(button=>button.onclick=async e=>{
    e.stopPropagation();
    const row=await directMessageForRefresh(button.dataset.dmEdit);
    if(!row||row.sender_id!==state.profile.id||row.message_kind!=='text')return;
    state.replyingTo=null;state.editingMessage=row;
    const input=$('#dm-input');if(input){input.value=row.body||'';input.focus();}
    renderDmReplyComposer();syncDmComposerAction();
  });
  root.querySelectorAll?.('[data-dm-delete]').forEach(button=>button.onclick=async e=>{
    e.stopPropagation();
    const id=button.dataset.dmDelete;
    if(!id||!confirm('Apagar esta mensagem?'))return;
    const {error}=await supabase.from('direct_messages').update({
      body:'',message_kind:'deleted',deleted_at:new Date().toISOString()
    }).eq('id',id).eq('sender_id',state.profile.id);
    if(error)return toast('A mensagem se recusou a desaparecer.');
    if(state.editingMessage?.id===id){state.editingMessage=null;renderDmReplyComposer();}
    refreshDirectMessageBubble(id);
  });
  if(!root.dataset.dmLongPressBound){
    root.dataset.dmLongPressBound='1';
    let timer=null,target=null;
    const clear=()=>{clearTimeout(timer);timer=null;target=null;};
    root.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse')return;
      target=e.target.closest('.dm-bubble');
      if(!target)return;
      timer=setTimeout(()=>{target?.classList.add('actions-open');try{navigator.vibrate?.(12);}catch{}},520);
    },{passive:true});
    root.addEventListener('pointerup',clear,{passive:true});
    root.addEventListener('pointercancel',clear,{passive:true});
    root.addEventListener('pointermove',clear,{passive:true});
  }
}
function filterChatMessages(term=''){
  const query=String(term||'').trim().toLowerCase();
  const bubbles=[...document.querySelectorAll('#dm-log .dm-bubble')];
  bubbles.forEach(b=>b.classList.remove('dm-search-match'));
  if(query.length<2)return;
  const matches=bubbles.filter(b=>String(b.dataset.dmText||'').includes(query));
  matches.forEach(b=>b.classList.add('dm-search-match'));
  matches[0]?.scrollIntoView({behavior:'smooth',block:'center'});
  const input=$('#dm-chat-search-input');
  if(input)input.setAttribute('data-results',String(matches.length));
}

async function handleDirectMessageMutation(row){
  if(!row?.id||!state.chatWindowOpen||!state.directPeerId)return;
  const belongs=(row.sender_id===state.profile.id&&row.recipient_id===state.directPeerId)||(row.sender_id===state.directPeerId&&row.recipient_id===state.profile.id);
  if(belongs)await refreshDirectMessageBubble(row.id);
}
async function repairLegacyVoicePlayers(root=document){
  const players=[...root.querySelectorAll?.('.dm-voice-audio')||[]].filter(audio=>!audio.dataset.voiceRepaired&&audio.dataset.voiceType&&audio.dataset.voiceType!=='audio/wav').slice(0,30);
  for(const audio of players){
    audio.dataset.voiceRepaired='working';
    try{
      const source=audio.querySelector('source');
      const src=source?.src||audio.currentSrc;
      if(!src){audio.dataset.voiceRepaired='skip';continue;}
      const response=await fetch(src,{cache:'force-cache'});
      if(!response.ok)throw new Error('voice fetch failed');
      const normalized=await normalizeVoiceBlob(await response.blob());
      if(normalized.type!=='audio/wav')throw new Error('voice normalize failed');
      const local=URL.createObjectURL(normalized.blob);
      audio.dataset.voiceObjectUrl=local;
      audio.innerHTML=`<source src="${escapeAttr(local)}" type="audio/wav">Seu navegador recusou este áudio.`;
      audio.load();
      audio.dataset.voiceRepaired='yes';
    }catch{
      audio.dataset.voiceRepaired='failed';
    }
  }
}
function updateChatPeerHeader(peer){
  if(!peer||state.directPeerId!==peer.id)return;
  const p=presenceView(peer);
  const muted=isPeerMuted(peer.id);
  const title=$('#dm-restore-name');
  if(title){
    title.innerHTML=`<i class="presence-dot ${p.mode}"></i>${identityNameHtml(peer.id,peer.display_name)}${muted?' · 🔇':''}`;
    title.title=`Abrir conversa com ${peer.display_name}`;
  }
  const name=$('#dm-peer-profile-name');if(name)name.innerHTML=identityNameHtml(peer.id,peer.display_name);
  const status=$('#dm-peer-status');
  if(status){
    status.textContent=peer.status_message||'';
    status.title=peer.status_message||'';
    status.classList.toggle('hidden',!peer.status_message);
  }
  const small=$('.dm-peer-heading>small');
  if(small)small.innerHTML=`<i class="presence-dot ${p.mode}"></i> ${p.label} · @${escapeHtml(peer.handle)}${muted?' · mutado':''}`;
  const listening=$('#dm-peer-listening');
  if(listening)listening.innerHTML=chatNowPlayingHtml(peer,{compact:true});
  const orb=$('.dm-msn-status-orb');
  if(orb){orb.className=`dm-msn-status-orb ${p.mode}`;orb.title=p.label;}
}


let messagesRefreshTimer=null;
function scheduleMessagesRefresh(delay=180){
  if(state.tab!=='messages')return;
  clearTimeout(messagesRefreshTimer);
  messagesRefreshTimer=setTimeout(()=>{
    messagesRefreshTimer=null;
    if(state.tab==='messages')scheduleMessagesRefresh();
  },Math.max(60,Number(delay)||180));
}

// Lista de conversas (PR B mobile): prévia/horário/não-lidas derivados
// das mensagens reais dos dois lados. Helpers puros e expostos em
// window.__avessoChatList para o spec sintético cobrir a lógica sem
// sessão (mesmo espírito dos specs de CSS com markup real).
function conversationPreview(row,meId){
  if(!row)return'';
  const mine=row.sender_id===meId;
  let label='';
  if(row.deleted_at||row.message_kind==='deleted')label='mensagem apagada';
  else if(row.message_kind==='attention')label='⚡ chamou atenção';
  else if(row.message_kind==='audio'||String(row.attachment_type||'').startsWith('audio/'))label='🎙 áudio';
  else if(row.message_kind==='image'||String(row.attachment_type||'').startsWith('image/'))label='▧ imagem';
  else if(row.message_kind==='file'||row.attachment_name)label='▤ '+(row.attachment_name||'arquivo');
  else label=String(row.body||'').replace(/\s+/g,' ').trim();
  if(label.length>90)label=label.slice(0,89).trimEnd()+'…';
  return (mine?'você: ':'')+(label||'mensagem');
}
function conversationTimeLabel(value,now=new Date()){
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return'';
  const sameDay=date.getFullYear()===now.getFullYear()&&date.getMonth()===now.getMonth()&&date.getDate()===now.getDate();
  if(sameDay)return date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  const opts=date.getFullYear()===now.getFullYear()
    ?{day:'2-digit',month:'2-digit'}
    :{day:'2-digit',month:'2-digit',year:'2-digit'};
  return date.toLocaleDateString('pt-BR',opts);
}
function buildConversationList(friends=[],rows=[],unreadBy={},meId=''){
  const friendById=new Map((friends||[]).map(f=>[f.id,f]));
  const lastByPeer=new Map();
  // rows vêm ordenadas desc por created_at: a primeira de cada par é a última.
  for(const row of rows||[]){
    const peerId=row.sender_id===meId?row.recipient_id:row.sender_id;
    if(!friendById.has(peerId)||lastByPeer.has(peerId))continue;
    lastByPeer.set(peerId,row);
  }
  const conversations=[...lastByPeer.entries()]
    .map(([peerId,last])=>({friend:friendById.get(peerId),last,unread:unreadBy[peerId]||0}))
    .sort((a,b)=>new Date(b.last.created_at)-new Date(a.last.created_at));
  const idle=(friends||[])
    .filter(f=>!lastByPeer.has(f.id))
    .sort((a,b)=>String(a.display_name||'').localeCompare(String(b.display_name||''),'pt-BR'));
  return{conversations,idle};
}
window.__avessoChatList={buildConversationList,conversationPreview,conversationTimeLabel,syncDmComposerAction};

async function renderMessagesPage(){
  if(state.tab!=='messages')return;
  const friends=(await acceptedFriendProfiles())||[];
  const me=state.profile.id;
  // IDs vêm de profiles (uuid); o filtro evita quebrar o .or() do PostgREST.
  const friendIds=friends.map(f=>f.id).filter(id=>/^[A-Za-z0-9-]+$/.test(String(id)));
  const [unreadRes,recentRes]=await Promise.all([
    supabase.from('direct_messages')
      .select('sender_id')
      .eq('recipient_id',me)
      .is('read_at',null)
      .limit(500),
    friendIds.length
      ?supabase.from('direct_messages')
        .select('id,sender_id,recipient_id,body,message_kind,attachment_name,attachment_type,deleted_at,created_at')
        .or(`and(sender_id.eq.${me},recipient_id.in.(${friendIds.join(',')})),and(recipient_id.eq.${me},sender_id.in.(${friendIds.join(',')}))`)
        .order('created_at',{ascending:false})
        .limit(500)
      :Promise.resolve({data:[]})
  ]);
  const unreadBy={};
  (unreadRes.data||[]).forEach(row=>{unreadBy[row.sender_id]=(unreadBy[row.sender_id]||0)+1;});
  const {conversations,idle}=buildConversationList(friends,recentRes.data||[],unreadBy,me);
  if(state.tab!=='messages')return;
  $('#feed-status').classList.add('hidden');
  const conversationRow=({friend:f,last,unread})=>{
    const p=presenceView(f),muted=isPeerMuted(f.id);
    return `<button class="conversation-row${unread?' has-unread':''}" data-open-chat="${f.id}" aria-label="Abrir conversa com ${escapeAttr(f.display_name)}${unread?`, ${unread} não lida${unread>1?'s':''}`:''}">
      <span class="conversation-avatar"><span class="mini-avatar">${avatarHtml(f.avatar_url,f.display_name)}</span><i class="presence-dot ${p.mode}" title="${escapeAttr(p.label)}"></i></span>
      <span class="conversation-main">
        <span class="conversation-top"><b>${identityNameHtml(f.id,f.display_name)}${muted?' <i class="muted-mark">🔇</i>':''}</b><time datetime="${escapeAttr(last.created_at)}">${conversationTimeLabel(last.created_at)}</time></span>
        <span class="conversation-bottom"><small class="conversation-preview">${escapeHtml(conversationPreview(last,me))}</small>${unread?`<strong class="friend-unread-badge">${unread>99?'99+':unread}</strong>`:''}</span>
      </span>
    </button>`;
  };
  const idleRow=f=>{
    const p=presenceView(f),muted=isPeerMuted(f.id),unread=unreadBy[f.id]||0;
    return `<button class="compact-friend" data-open-chat="${f.id}"><span class="mini-avatar">${avatarHtml(f.avatar_url,f.display_name)}</span><span><b>${identityNameHtml(f.id,f.display_name)}${muted?' <i class="muted-mark">🔇</i>':''}</b><small>@${escapeHtml(f.handle)} · iniciar conversa</small></span><i class="presence-dot ${p.mode}"></i><em>${p.label}${muted?' · mutado':''}</em>${unread?`<strong class="friend-unread-badge">${unread>99?'99+':unread}</strong>`:''}</button>`;
  };
  $('#feed-list').innerHTML=`<section class="messages-hub">
    <header class="messages-hub-head"><div><span class="section-code">MSN.EXE // AMIZADES HUMANAS</span><h2>Conversas</h2><p>Sua lista de gente que você aceitou voluntariamente. Toque em alguém e a janela aparece, porque 2006 ainda tinha algumas ideias úteis.</p></div>
    <div class="messages-head-controls"><label class="presence-picker">aparecer como <select id="presence-mode-select"><option value="online">● online</option><option value="away">◐ ausente</option><option value="invisible">○ invisível</option></select></label><button id="notification-permission-button" class="notification-permission-button">${notificationPermissionLabel()}</button></div></header>
    ${conversations.length?`<h3 class="messages-section-title">conversas // atividade recente</h3><div class="conversation-list">${conversations.map(conversationRow).join('')}</div>`:''}
    ${idle.length?`<h3 class="messages-section-title">amigos // iniciar conversa</h3><div class="compact-friend-grid">${idle.map(idleRow).join('')}</div>`:''}
    ${!friends.length?'<div class="dm-empty">Nenhum amigo aceito. Uma lista de contatos vazia é muito minimalista até para nós.</div>':''}
  </section>`;
  $('#presence-mode-select').value=state.profile.presence_mode||'online';
  $('#presence-mode-select').onchange=e=>setPresenceMode(e.target.value);
  $('#notification-permission-button')?.addEventListener('click',async()=>{await requestBrowserNotifications();const b=$('#notification-permission-button');if(b)b.textContent=notificationPermissionLabel();});
  $$('[data-open-chat]').forEach(b=>b.onclick=()=>openChatWindow(b.dataset.openChat));
  startDirectRealtime();
}

document.addEventListener('pointerdown',e=>{
  const menu=$('#dm-options-menu');
  const windowControl=e.target.closest?.('#dm-minimize,#dm-maximize,#dm-close');
  if(menu&&!menu.classList.contains('hidden')&&!windowControl&&!e.target.closest('#dm-options-menu,#dm-options'))setChatOptionsOpen(false);
  const emoji=$('#dm-emoticon-palette');
  if(emoji&&!emoji.classList.contains('hidden')&&!e.target.closest('#dm-emoticon-palette,#dm-emoticons'))emoji.classList.add('hidden');
  if(!e.target.closest('.feed-emoticon-palette,#post-emoticons,#story-comment-emoticons,[data-reply-emoticons],#pc-emoticons'))closeFeedEmoticonPalettes();
});

function preferredVoiceMime(){
  if(!window.MediaRecorder)return'';
  const candidates=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm','audio/ogg'];
  return candidates.find(type=>MediaRecorder.isTypeSupported?.(type))||'';
}
async function normalizeVoiceBlob(blob){
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtx||!blob?.size)return{blob,type:blob?.type||'audio/webm',duration:null};
  let ctx;
  try{
    ctx=new AudioCtx();
    const decoded=await ctx.decodeAudioData((await blob.arrayBuffer()).slice(0));
    const targetRate=16000;
    const frames=Math.max(1,Math.ceil(decoded.duration*targetRate));
    const mono=new Float32Array(frames);
    const channels=decoded.numberOfChannels;
    const ratio=decoded.sampleRate/targetRate;
    const channelData=Array.from({length:channels},(_,i)=>decoded.getChannelData(i));
    for(let i=0;i<frames;i++){
      const pos=i*ratio;
      const i0=Math.min(decoded.length-1,Math.floor(pos));
      const i1=Math.min(decoded.length-1,i0+1);
      const frac=pos-i0;
      let sum=0;
      for(let ch=0;ch<channels;ch++){
        const data=channelData[ch];
        sum+=(data[i0]||0)+((data[i1]||0)-(data[i0]||0))*frac;
      }
      mono[i]=Math.max(-1,Math.min(1,sum/Math.max(1,channels)));
    }
    const out=new ArrayBuffer(44+frames*2);
    const view=new DataView(out);
    const write=(offset,str)=>{for(let i=0;i<str.length;i++)view.setUint8(offset+i,str.charCodeAt(i));};
    write(0,'RIFF');view.setUint32(4,36+frames*2,true);write(8,'WAVE');write(12,'fmt ');
    view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
    view.setUint32(24,targetRate,true);view.setUint32(28,targetRate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
    write(36,'data');view.setUint32(40,frames*2,true);
    let offset=44;
    for(let i=0;i<frames;i++,offset+=2){
      const sample=mono[i]<0?mono[i]*0x8000:mono[i]*0x7fff;
      view.setInt16(offset,sample,true);
    }
    return{blob:new Blob([out],{type:'audio/wav'}),type:'audio/wav',duration:Math.max(1,Math.round(decoded.duration))};
  }catch{
    return{blob,type:blob.type||'audio/webm',duration:null};
  }finally{
    try{await ctx?.close?.();}catch{}
  }
}
function voiceExtension(type=''){
  if(type.includes('wav'))return'wav';
  if(type.includes('ogg'))return'ogg';
  if(type.includes('mp4'))return'm4a';
  if(type.includes('mpeg'))return'mp3';
  return'webm';
}
function voiceElapsed(){
  if(!state.voiceStartedAt)return'0:00';
  const sec=Math.max(0,Math.floor((Date.now()-state.voiceStartedAt)/1000));
  return `${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;
}
function syncDmComposerAction(){
  const input=$('#dm-input');
  const send=$('#dm-send-action');
  const mic=$('#dm-voice-action');
  const hasText=Boolean(input?.value.trim());
  const recording=state.voiceRecorder?.state==='recording'||state.voicePendingStart;
  // Enviar NUNCA some atrás do microfone (auditoria 11/12): é submit
  // sempre presente; sem texto o submit é no-op em sendDirectMessage.
  if(send){
    send.type='submit';
    send.classList.toggle('text-ready',hasText);
    send.setAttribute('aria-label',state.editingMessage?'Salvar edição':'Enviar mensagem');
    send.title=state.editingMessage?'Salvar edição':'Enviar mensagem';
    send.innerHTML=state.editingMessage?'<b>SALVAR →</b>':'<b>ENVIAR →</b>';
  }
  if(mic){
    mic.type='button';
    mic.classList.toggle('recording',recording);
    mic.setAttribute('aria-label',recording?'Solte para enviar áudio':'Segure para gravar áudio');
    mic.title=recording?'Solte para enviar':'Segure para gravar voz';
    mic.innerHTML=recording
      ?`<span class="dm-rec-dot"></span><b>REC ${voiceElapsed()}</b><small>solte</small>`
      :'<span class="avesso-mic-icon" aria-hidden="true"><i></i></span><small>SEGURE</small>';
  }
}
function syncVoiceRecordingUI(){syncDmComposerAction();}
function clearVoiceRecordingState(){
  clearInterval(state.voiceTimer);
  state.voiceTimer=null;
  state.voiceRecorder=null;
  state.voicePendingStart=false;
  state.voiceStream?.getTracks?.().forEach(track=>track.stop());
  state.voiceStream=null;
  state.voiceChunks=[];
  state.voiceStartedAt=0;
  state.voicePeerId=null;
  syncVoiceRecordingUI();
}
function cancelVoiceRecording(quiet=false){
  state.voiceHoldActive=false;
  if(state.voiceRecorder){
    try{
      state.voiceRecorder.onstop=null;
      if(state.voiceRecorder.state!=='inactive')state.voiceRecorder.stop();
    }catch{}
  }
  clearVoiceRecordingState();
  if(!quiet)toast('Gravação cancelada. O microfone voltou ao silêncio.');
}
async function startVoiceRecording({hold=false}={}){
  if(state.voiceRecorder||state.voicePendingStart||!state.directPeerId)return false;
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){toast('Este navegador não oferece gravação de voz por aqui.');return false;}
  state.voicePendingStart=true;
  syncVoiceRecordingUI();
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    if(hold&&!state.voiceHoldActive){
      stream.getTracks().forEach(track=>track.stop());
      state.voicePendingStart=false;syncVoiceRecordingUI();return false;
    }
    const mime=preferredVoiceMime();
    const recorder=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
    const peerId=state.directPeerId;
    state.voiceStream=stream;
    state.voiceRecorder=recorder;
    state.voicePendingStart=false;
    state.voiceChunks=[];
    state.voiceStartedAt=Date.now();
    state.voicePeerId=peerId;
    recorder.ondataavailable=e=>{if(e.data?.size)state.voiceChunks.push(e.data);};
    recorder.onerror=()=>{clearVoiceRecordingState();toast('A gravação tropeçou no próprio cabo.');};
    recorder.onstop=async()=>{
      const chunks=[...state.voiceChunks];
      const type=(recorder.mimeType||mime||'audio/ogg').split(';')[0];
      const startedAt=state.voiceStartedAt;
      clearInterval(state.voiceTimer);state.voiceTimer=null;
      stream.getTracks().forEach(track=>track.stop());
      state.voiceRecorder=null;state.voiceStream=null;state.voiceChunks=[];state.voiceStartedAt=0;state.voicePeerId=null;state.voicePendingStart=false;
      syncVoiceRecordingUI();
      if(!chunks.length)return toast('O áudio terminou antes de começar.');
      const rawBlob=new Blob(chunks,{type});
      const normalized=await normalizeVoiceBlob(rawBlob);
      const finalBlob=normalized.blob;
      const finalType=normalized.type||type;
      const duration=normalized.duration||Math.max(1,Math.round((Date.now()-startedAt)/1000));
      if(finalBlob.size>10*1024*1024)return toast('Áudio acima de 10 MB. Nem o AVESSO precisa de um podcast inteiro.');
      const ext=voiceExtension(finalType);
      const file=new File([finalBlob],`voz-${Date.now()}.${ext}`,{type:finalType});
      const optimisticId=`voice-local-${crypto.randomUUID()}`;
      const optimisticUrl=URL.createObjectURL(finalBlob);
      if(state.chatWindowOpen&&state.directPeerId===peerId){
        appendDirectMessage({
          id:optimisticId,
          sender_id:state.profile.id,
          recipient_id:peerId,
          body:`Mensagem de voz · ${duration}s`,
          message_kind:'audio',
          attachment_url:optimisticUrl,
          attachment_name:file.name,
          attachment_type:finalType,
          attachment_size:file.size,
          created_at:new Date().toISOString()
        });
      }
      await sendDirectAttachment(file,{recipientId:peerId,voiceDuration:duration,optimisticId,optimisticUrl});
    };
    recorder.start(250);
    state.voiceTimer=setInterval(()=>{
      syncVoiceRecordingUI();
      if(Date.now()-state.voiceStartedAt>=180000&&state.voiceRecorder?.state==='recording')state.voiceRecorder.stop();
    },250);
    syncVoiceRecordingUI();
    return true;
  }catch(err){
    clearVoiceRecordingState();
    if(String(err?.name)==='NotAllowedError')return toast('O microfone foi bloqueado. Libere a permissão do site para enviar voz.');
    toast('Não consegui abrir o microfone. A tecnologia continua com senso de humor.');
    return false;
  }
}
function stopVoiceRecording({send=true}={}){
  state.voiceHoldActive=false;
  if(!state.voiceRecorder){
    if(!send){state.voicePendingStart=false;syncVoiceRecordingUI();}
    return;
  }
  if(!send){
    cancelVoiceRecording(true);
    return;
  }
  try{
    if(state.voiceRecorder.state==='recording')state.voiceRecorder.stop();
  }catch{clearVoiceRecordingState();}
}
function bindHoldToTalk(){
  const mic=$('#dm-voice-action');
  const input=$('#dm-input');
  if(!input)return;
  input.addEventListener('input',syncDmComposerAction);
  if(!mic){syncDmComposerAction();return;}
  // O microfone é botão próprio: gravar não depende do campo estar
  // vazio, e o enviar continua visível ao lado dele o tempo todo.
  mic.onpointerdown=e=>{
    if(e.button!==0&&e.pointerType==='mouse')return;
    e.preventDefault();
    try{mic.setPointerCapture(e.pointerId);}catch{}
    state.voiceHoldActive=true;
    startVoiceRecording({hold:true});
  };
  mic.onpointerup=e=>{
    e.preventDefault();
    state.voiceHoldActive=false;
    stopVoiceRecording({send:true});
  };
  mic.onpointercancel=e=>{
    e.preventDefault();
    stopVoiceRecording({send:false});
  };
  mic.oncontextmenu=e=>e.preventDefault();
  syncDmComposerAction();
}

const CHAT_GEOMETRY_KEY='avesso.chat.geometry.v2';
function chatDesktopEnabled(){
  return window.matchMedia('(min-width: 821px)').matches;
}
function defaultChatGeometry(){
  const width=Math.min(560,Math.max(360,window.innerWidth-44));
  const height=Math.min(680,Math.max(320,window.innerHeight-70));
  return {left:Math.max(8,window.innerWidth-width-22),top:Math.max(8,window.innerHeight-height-18),width,height};
}
function clampChatGeometry(geometry={}){
  const gap=6;
  const minWidth=Math.min(300,Math.max(280,window.innerWidth-gap*2));
  const minHeight=Math.min(280,Math.max(250,window.innerHeight-gap*2));
  const maxWidth=Math.max(minWidth,window.innerWidth-gap*2);
  const maxHeight=Math.max(minHeight,window.innerHeight-gap*2);
  const width=Math.min(maxWidth,Math.max(minWidth,Number(geometry.width)||560));
  const height=Math.min(maxHeight,Math.max(minHeight,Number(geometry.height)||650));
  const left=Math.min(window.innerWidth-width-gap,Math.max(gap,Number(geometry.left)||gap));
  const top=Math.min(window.innerHeight-height-gap,Math.max(gap,Number(geometry.top)||gap));
  return {left,top,width,height};
}
function loadChatGeometry(){
  if(state.chatGeometry)return state.chatGeometry;
  try{
    const saved=JSON.parse(localStorage.getItem(CHAT_GEOMETRY_KEY)||'null');
    state.chatGeometry=clampChatGeometry(saved||defaultChatGeometry());
  }catch{state.chatGeometry=clampChatGeometry(defaultChatGeometry());}
  return state.chatGeometry;
}
function saveChatGeometry(){
  if(!state.chatGeometry)return;
  try{localStorage.setItem(CHAT_GEOMETRY_KEY,JSON.stringify(state.chatGeometry));}catch{}
}
function applyChatGeometry(){
  const win=$('#dm-floating-window');if(!win)return;
  if(!chatDesktopEnabled()){
    ['left','top','right','bottom','width','height'].forEach(prop=>win.style.removeProperty(prop));
    win.classList.remove('maximized','desktop-windowed','docked-minimized');
    return;
  }
  win.classList.add('desktop-windowed');
  if(state.chatWindowMinimized){
    win.classList.remove('maximized');
    win.classList.add('docked-minimized');
    Object.assign(win.style,{left:'auto',top:'auto',right:'16px',bottom:'16px',width:'min(320px, calc(100vw - 24px))',height:'58px'});
    return;
  }
  win.classList.remove('docked-minimized');
  if(state.chatMaximized){
    win.classList.add('maximized');
    Object.assign(win.style,{left:'6px',top:'6px',right:'auto',bottom:'auto',width:'calc(100vw - 12px)',height:'calc(100vh - 12px)'});
    return;
  }
  win.classList.remove('maximized');
  const g=loadChatGeometry();
  Object.assign(win.style,{left:`${g.left}px`,top:`${g.top}px`,right:'auto',bottom:'auto',width:`${g.width}px`,height:`${g.height}px`});
}
function toggleChatMaximize(){
  if(!state.chatWindowOpen||!chatDesktopEnabled())return;
  if(state.chatWindowMinimized){state.chatWindowMinimized=false;ensureChatWindow().classList.remove('minimized');}
  state.chatMaximized=!state.chatMaximized;
  const button=$('#dm-maximize');
  if(button){button.textContent=state.chatMaximized?'❐':'□';button.title=state.chatMaximized?'Restaurar tamanho':'Maximizar';}
  applyChatGeometry();
}
function ensureChatResizeHandles(win){
  if(!chatDesktopEnabled())return;
  ['n','e','s','w','ne','nw','se','sw'].forEach(dir=>{
    if(win.querySelector(`[data-chat-resize="${dir}"]`))return;
    const handle=document.createElement('span');
    handle.className=`dm-resize-handle dm-resize-${dir}`;
    handle.dataset.chatResize=dir;
    handle.setAttribute('aria-hidden','true');
    win.appendChild(handle);
  });
}
function snapChatGeometry(geometry){
  if(!geometry||!chatDesktopEnabled())return geometry;
  const snap=18;
  const g={...geometry};
  const maxLeft=Math.max(6,window.innerWidth-g.width-6);
  const maxTop=Math.max(6,window.innerHeight-g.height-6);
  if(g.left<=snap)g.left=6;
  if(Math.abs((g.left+g.width)-window.innerWidth)<=snap)g.left=maxLeft;
  if(g.top<=snap)g.top=6;
  if(Math.abs((g.top+g.height)-window.innerHeight)<=snap)g.top=maxTop;
  return clampChatGeometry(g);
}
function startChatPointerAction(event,mode){
  if(!chatDesktopEnabled()||event.button!==0)return;
  if(state.chatMaximized)return;
  if(mode!=='move'&&state.chatWindowMinimized)return;
  const win=ensureChatWindow();
  const rect=win.getBoundingClientRect();
  const start={x:event.clientX,y:event.clientY,left:rect.left,top:rect.top,width:rect.width,height:state.chatWindowMinimized?loadChatGeometry().height:rect.height};
  const minW=Math.min(330,Math.max(300,window.innerWidth-12));
  const minH=Math.min(320,Math.max(280,window.innerHeight-12));
  document.documentElement.classList.add('dm-window-interacting');
  event.preventDefault();
  const move=ev=>{
    const dx=ev.clientX-start.x,dy=ev.clientY-start.y;
    let left=start.left,top=start.top,width=start.width,height=start.height;
    if(mode==='move'){
      left=start.left+dx;top=start.top+dy;
    }else{
      if(mode.includes('e'))width=start.width+dx;
      if(mode.includes('s'))height=start.height+dy;
      if(mode.includes('w')){width=start.width-dx;left=start.left+dx;}
      if(mode.includes('n')){height=start.height-dy;top=start.top+dy;}
      if(width<minW){if(mode.includes('w'))left-=minW-width;width=minW;}
      if(height<minH){if(mode.includes('n'))top-=minH-height;height=minH;}
    }
    const maxW=window.innerWidth-12,maxH=window.innerHeight-12;
    if(width>maxW){if(mode.includes('w'))left-=maxW-width;width=maxW;}
    if(height>maxH){if(mode.includes('n'))top-=maxH-height;height=maxH;}
    left=Math.max(6,Math.min(left,window.innerWidth-width-6));
    top=Math.max(6,Math.min(top,window.innerHeight-(state.chatWindowMinimized?38:height)-6));
    state.chatGeometry={left,top,width,height};
    Object.assign(win.style,{left:`${left}px`,top:`${top}px`,right:'auto',bottom:'auto',width:`${width}px`,height:state.chatWindowMinimized?'38px':`${height}px`});
  };
  const up=()=>{
    window.removeEventListener('pointermove',move);
    window.removeEventListener('pointerup',up);
    document.documentElement.classList.remove('dm-window-interacting');
    state.chatGeometry=snapChatGeometry(state.chatGeometry||start);
    saveChatGeometry();
    applyChatGeometry();
  };
  window.addEventListener('pointermove',move);
  window.addEventListener('pointerup',up,{once:true});
}
function installChatDesktopWindowing(){
  const win=ensureChatWindow();
  if(!chatDesktopEnabled()){applyChatGeometry();return;}
  ensureChatResizeHandles(win);
  const head=$('#dm-floating-head');
  if(head){
    head.onpointerdown=e=>{
      if(e.target.closest('button,.dm-window-controls,.dm-options-menu'))return;
      startChatPointerAction(e,'move');
    };
    head.ondblclick=e=>{
      if(e.target.closest('button,.dm-window-controls,.dm-options-menu'))return;
      toggleChatMaximize();
    };
  }
  win.querySelectorAll('[data-chat-resize]').forEach(handle=>{
    handle.onpointerdown=e=>{e.stopPropagation();startChatPointerAction(e,handle.dataset.chatResize);};
  });
  applyChatGeometry();
}
window.addEventListener('resize',()=>{if(state.chatWindowOpen)applyChatGeometry();});

function ensureChatWindow(){
  let win=$('#dm-floating-window');
  if(!win){win=document.createElement('section');win.id='dm-floating-window';win.className='dm-floating-window hidden';document.body.appendChild(win);}
  return win;
}
function chatOptionsMobile(){
  return window.matchMedia?.('(max-width: 820px)').matches;
}
function prepareChatOptionsMenu(){
  const win=$('#dm-floating-window');
  const menu=$('#dm-options-menu');
  if(!win||!menu)return;
  if(chatOptionsMobile()&&menu.parentElement!==win)win.appendChild(menu);
  if(chatOptionsMobile()){
    const head=win.querySelector('header.dm-floating-head');
    const winRect=win.getBoundingClientRect();
    const headRect=head?.getBoundingClientRect();
    const top=Math.max(78,Math.round((headRect?.bottom??(winRect.top+112))-winRect.top+4));
    menu.style.setProperty('--dm-options-mobile-top',top+'px');
    let close=menu.querySelector('.dm-options-mobile-close');
    if(!close){
      close=document.createElement('button');
      close.type='button';
      close.className='dm-options-mobile-close';
      close.textContent='× fechar';
      close.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();setChatOptionsOpen(false);});
      menu.prepend(close);
    }
  }
}
function setChatOptionsOpen(open){
  const win=$('#dm-floating-window');
  const menu=$('#dm-options-menu');
  const button=$('#dm-options');
  if(!win||!menu)return;
  if(open)prepareChatOptionsMenu();
  menu.classList.toggle('hidden',!open);
  win.classList.toggle('options-open',Boolean(open));
  button?.setAttribute('aria-expanded',String(Boolean(open)));
  if(open){
    menu.scrollTop=0;
    requestAnimationFrame(()=>menu.querySelector('button,select,input')?.focus?.({preventScroll:true}));
  }
}
function toggleChatOptions(){
  const menu=$('#dm-options-menu');
  if(!menu)return;
  setChatOptionsOpen(menu.classList.contains('hidden'));
}
async function openChatWindow(peerId,{keepMinimized=false,markRead=true}={}){
  if(!peerId)return;
  if(state.voiceRecorder&&state.voicePeerId&&state.voicePeerId!==peerId)cancelVoiceRecording(true);
  const [peer,messages]=await Promise.all([profileById(peerId),loadDirectConversation(peerId,{markRead})]);
  if(!peer)return toast('Essa pessoa sumiu da lista. Dramático.');
  if(markRead)document.querySelector(`[data-open-chat="${CSS.escape(String(peerId))}"] .friend-unread-badge`)?.remove();
  state.directPeerId=peerId;state.chatWindowOpen=true;
  if(!keepMinimized)state.chatWindowMinimized=false;
  const p=presenceView(peer);
  const mePresence=presenceView(state.profile);
  const muted=isPeerMuted(peerId);
  const theme=state.profile?.chat_theme||'bbs_cyan';
  const chatWallpaper=state.profile?.chat_wallpaper||'none';
  const win=ensureChatWindow();
  win.dataset.peerId=peerId;
  win.dataset.peerName=peer.display_name||'';
  win.dataset.peerHandle=peer.handle||'';
  win.dataset.peerAvatar=peer.avatar_url||'';
  win.className=`dm-floating-window ${chatThemeClass(theme)} ${state.chatWindowMinimized?'minimized':''}`;
  win.style.setProperty('--dm-chat-wallpaper',chatWallpaperCss(chatWallpaper));
  win.dataset.chatTheme=theme;
  win.dataset.chatWallpaper=chatWallpaper;
  win.innerHTML=`<div class="dm-msn-titlebar" id="dm-floating-head">
      <span class="dm-msn-appmark">▓ AVESSO.MSG</span>
      <button id="dm-restore-name" class="dm-title-peer" data-profile-id="${peer.id}" title="Abrir conversa com ${escapeAttr(peer.display_name)}"><i class="presence-dot ${p.mode}"></i>${identityNameHtml(peer.id,peer.display_name)}${muted?' · 🔇':''}</button>
      <span class="dm-msn-era">56K // 2026</span>
      <div class="dm-window-controls"><button id="dm-minimize" aria-label="Minimizar conversa" title="${state.chatWindowMinimized?'Restaurar':'Minimizar'}">${state.chatWindowMinimized?'↥':'_'}</button><button id="dm-maximize" aria-label="Maximizar conversa" title="${state.chatMaximized?'Restaurar tamanho':'Maximizar'}">${state.chatMaximized?'❐':'□'}</button><button id="dm-close" aria-label="Fechar conversa" title="Fechar">×</button></div>
    </div>
    <header class="dm-floating-head">
      <button class="mini-avatar profile-avatar-button" id="dm-peer-avatar">${avatarHtml(peer.avatar_url,peer.display_name)}</button>
      <div class="dm-peer-heading"><span class="dm-conversation-label">CONVERSANDO COM</span><div class="dm-peer-identity-row"><button class="dm-peer-name" id="dm-peer-profile-name" data-profile-id="${peer.id}">${identityNameHtml(peer.id,peer.display_name)}</button><span id="dm-peer-status" class="dm-user-status ${peer.status_message?'':'hidden'}" title="${escapeAttr(peer.status_message||'')}">${escapeHtml(peer.status_message||'')}</span><div id="dm-peer-listening" class="dm-listening-inline">${chatNowPlayingHtml(peer,{compact:true})}</div></div><small><i class="presence-dot ${p.mode}"></i> ${p.label} · @${escapeHtml(peer.handle)}${muted?' · mutado':''}</small></div>
      <div class="dm-head-actions"><span class="dm-msn-status-orb ${p.mode}" title="${p.label}"></span><button id="dm-options" class="dm-kebab" aria-label="Opções da conversa" aria-expanded="false" title="Opções da conversa">•••</button></div>
      <div id="dm-options-menu" class="dm-options-menu dm-options-menu-head hidden">
        <div class="dm-options-user"><span class="mini-avatar">${avatarHtml(peer.avatar_url,peer.display_name)}</span><div><b>${identityNameHtml(peer.id,peer.display_name)}</b><small>@${escapeHtml(peer.handle)}</small></div></div>
        <button id="dm-visit-profile">↗ visitar o Canto</button>
        <button id="dm-mute-peer">${muted?'🔊 desmutar':'🔇 mutar'} notificações</button>
        <button id="dm-report-peer">⚑ denunciar usuário</button>
        <button id="dm-block-peer" class="danger">⊘ bloquear usuário</button>
        <label class="dm-away-setting"><span>MINHA AUSÊNCIA AUTOMÁTICA</span><select id="dm-away-after"><option value="5">5 minutos</option><option value="10">10 minutos</option><option value="15">15 minutos</option><option value="20">20 minutos</option><option value="30">30 minutos</option><option value="0">nunca</option></select></label><label class="dm-chat-listening-setting"><input id="dm-show-listening" type="checkbox" ${state.profile.chat_listening_visible!==false?'checked':''}><span><b>mostrar minha música nas conversas</b><small>o Canto pode continuar mostrando mesmo se você esconder daqui</small></span></label><div class="dm-status-setting"><span>MEU STATUS</span><div><input id="dm-status-message" maxlength="140" value="${escapeAttr(state.profile.status_message||'')}" placeholder="online, mas discutivelmente disponível"><button id="dm-save-status" type="button">salvar</button></div></div>
        <div class="dm-theme-section"><span>TEMA // PIXEL 199X → 2026</span><div class="dm-theme-grid">${CHAT_THEMES.map(([id,label,color])=>`<button type="button" class="chat-theme-choice ${theme===id?'active':''}" data-chat-theme="${id}" title="${escapeAttr(label)}"><i style="--theme-color:${color}"></i><b>${escapeHtml(label)}</b></button>`).join('')}</div></div>
        <div class="dm-wallpaper-section"><span>FUNDO // CONVERSA</span><div class="dm-chat-wallpaper-grid">${CHAT_WALLPAPERS.map(([slug,name])=>`<button type="button" class="dm-chat-wallpaper ${chatWallpaper===slug?'active':''}" data-chat-wallpaper="${escapeAttr(slug)}" title="${escapeAttr(name)}" style="${slug==='none'?'':'--chat-thumb:url(\''+wallpaperUrl(slug)+'\')'}"><i></i><b>${escapeHtml(name)}</b></button>`).join('')}</div></div>
      </div>
    </header>
    <div class="dm-window-body">
      <div id="dm-chat-search" class="dm-chat-search hidden"><input id="dm-chat-search-input" type="search" autocomplete="off" placeholder="buscar nesta conversa"><button id="dm-chat-search-close" type="button" aria-label="Fechar busca">×</button></div>
      <div class="dm-msn-conversation">
        <aside class="dm-msn-peer">
          <div class="dm-msn-peer-avatar">${avatarHtml(peer.avatar_url,peer.display_name)}</div>
          <b>${identityNameHtml(peer.id,peer.display_name)}</b>
          <small>@${escapeHtml(peer.handle)}</small>
          <span class="dm-msn-presence"><i class="presence-dot ${p.mode}"></i> ${p.label}${muted?' · 🔇 mutado':''}</span>
        </aside>
        <div class="dm-log" id="dm-log">${state.directHistoryHasMore?'<button id="dm-load-older" class="dm-load-older" type="button">carregar antigas</button>':''}${dmConversationHtml(messages)||'<div class="dm-empty">Nenhuma mensagem ainda. O silêncio foi entregue com sucesso.</div>'}</div>
        <aside class="dm-msn-self" title="Seu perfil nesta conversa">
          <div class="dm-msn-self-avatar">${avatarHtml(state.profile.avatar_url,state.profile.display_name)}</div>
          <b>${identityNameHtml(state.profile.id,state.profile.display_name)}</b>
          <small>@${escapeHtml(state.profile.handle)}</small>
          <span class="dm-msn-presence"><i class="presence-dot ${mePresence.mode}"></i> ${mePresence.label}</span>
        </aside>
      </div>
      <div id="dm-typing" class="dm-typing hidden">digitando...</div>
      <div id="dm-replying-to" class="dm-replying-to hidden"></div>
      <div class="dm-tools">
        <button id="dm-search" title="Buscar na conversa">⌕ buscar</button>
        <button id="dm-attention" title="Chamar atenção">⚡ chamar atenção</button>
        <button id="dm-attach" title="Enviar arquivo ou imagem">📎 arquivo</button>
        <input id="dm-file-input" type="file" hidden accept="image/*,audio/*,.pdf,.txt,.zip,.docx">
      </div>
      <form id="dm-form">
        <button id="dm-emoticons" class="dm-emoticon-trigger" type="button" title="Escolher emoticon" aria-label="Escolher emoticon">☺</button>
        <input id="dm-input" maxlength="1000" autocomplete="off" placeholder="Digite uma mensagem..." aria-label="Mensagem">
        <button id="dm-voice-action" class="dm-voice-action" type="button" aria-label="Segure para gravar áudio"></button>
        <button id="dm-send-action" class="dm-send-action" type="submit" aria-label="Enviar mensagem"><b>ENVIAR →</b></button>
        <div id="dm-emoticon-palette" class="dm-emoticon-palette dm-emoticon-window hidden">
          <div class="dm-emoticon-window-head"><b>Emoticons</b><button id="dm-emoticon-close" type="button" aria-label="Fechar emoticons">×</button></div>
          <div class="dm-emoticon-grid">${avessoEmoticonButtons('data-emoticon')}</div>
        </div>
      </form>
    </div>`;
  const minimizeButton=$('#dm-minimize');
  const maximizeButton=$('#dm-maximize');
  const closeButton=$('#dm-close');
  [minimizeButton,maximizeButton,closeButton].forEach(b=>{if(b)b.dataset.directChatControl='1';});
  bindChatControl(minimizeButton,toggleChatMinimize);
  bindChatControl(maximizeButton,toggleChatMaximize);
  bindChatControl(closeButton,()=>closeChatWindow());
  $('#dm-restore-name').onclick=e=>{e.stopPropagation();if(state.chatWindowMinimized)toggleChatMinimize();else $('#dm-input')?.focus();};
  $('#dm-peer-avatar').onclick=()=>openPublicProfile(peerId);
  $('#dm-peer-profile-name').onclick=()=>openPublicProfile(peerId);
  $('#dm-form').onsubmit=sendDirectMessage;
  $('#dm-attention').onclick=sendAttention;
  $('#dm-emoticons').onclick=e=>{e.stopPropagation();$('#dm-emoticon-palette').classList.toggle('hidden');$('#dm-options-menu')?.classList.add('hidden');};
  $('#dm-emoticon-close').onclick=e=>{e.stopPropagation();$('#dm-emoticon-palette').classList.add('hidden');$('#dm-input')?.focus();};
  $$('[data-emoticon]').forEach(b=>b.onclick=()=>{const input=$('#dm-input');input.value+=b.dataset.emoticon;input.focus();syncDmComposerAction();});
  $('#dm-search').onclick=()=>{const panel=$('#dm-chat-search');panel.classList.toggle('hidden');if(!panel.classList.contains('hidden'))setTimeout(()=>$('#dm-chat-search-input')?.focus(),40);};
  $('#dm-chat-search-close').onclick=()=>{const input=$('#dm-chat-search-input');if(input)input.value='';filterChatMessages('');$('#dm-chat-search').classList.add('hidden');};
  $('#dm-chat-search-input').oninput=e=>filterChatMessages(e.target.value);
  $('#dm-attach').onclick=()=>$('#dm-file-input').click();
  $('#dm-file-input').onchange=e=>{const file=e.target.files?.[0];if(file)showDirectAttachmentPreview(file);};
  $('#dm-load-older')?.addEventListener('click',loadMoreDirectHistory);
  bindDirectMessageActions(win);
  bindTypingIndicator();
  renderDmReplyComposer();
  bindHoldToTalk();
  bindChatControl($('#dm-options'),()=>{ $('#dm-emoticon-palette')?.classList.add('hidden'); toggleChatOptions(); });
  $('#dm-visit-profile').onclick=()=>{setChatOptionsOpen(false);openPublicProfile(peerId);};
  $('#dm-mute-peer').onclick=()=>toggleMutePeer(peerId);
  $('#dm-report-peer').onclick=()=>reportUser(peerId);
  $('#dm-block-peer').onclick=()=>blockChatPeer(peerId);
  const awaySelect=$('#dm-away-after');if(awaySelect){awaySelect.value=String(state.profile.away_after_minutes??10);awaySelect.onchange=e=>saveAwayAfterMinutes(e.target.value);}
  const showListening=$('#dm-show-listening');if(showListening)showListening.onchange=e=>saveChatListeningVisibility(e.target.checked);
  const saveStatus=$('#dm-save-status');if(saveStatus)saveStatus.onclick=saveQuickChatStatus;
  $$('.chat-theme-choice').forEach(b=>b.onclick=()=>setChatTheme(b.dataset.chatTheme));
  $$('[data-chat-wallpaper]').forEach(b=>b.onclick=()=>setChatWallpaper(b.dataset.chatWallpaper));
  prepareChatOptionsMenu();
  installChatDesktopWindowing();
  window.postMessage({type:'AVESSO_PRESENCE_REQUEST'},location.origin);
  syncVoiceRecordingUI();
  installChatScrollContainment(win);
  pinChatToLatest(win);
  repairLegacyVoicePlayers(win);
  try{
    window.dispatchEvent(new CustomEvent('avesso:chat-opened',{detail:{
      peerId,
      displayName:peer.display_name||'',
      handle:peer.handle||'',
      avatar:peer.avatar_url||''
    }}));
  }catch{}
}
function bindChatControl(button,action){
  if(!button||typeof action!=='function')return;
  let lastActivation=0;
  const activate=e=>{
    const now=Date.now();
    if(now-lastActivation<420){
      e?.preventDefault?.();
      e?.stopPropagation?.();
      return;
    }
    lastActivation=now;
    e?.preventDefault?.();
    e?.stopPropagation?.();
    action();
  };
  button.onclick=null;
  button.ontouchend=null;
  button.onpointerup=null;
  button.addEventListener('touchend',activate,{passive:false});
  button.addEventListener('click',activate);
  button.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault();
      activate(e);
    }
  });
}
if(!document.documentElement.dataset.chatWindowControlFallback){
  document.documentElement.dataset.chatWindowControlFallback='1';
  document.addEventListener('click',e=>{
    const button=e.target.closest?.('#dm-minimize,#dm-close');
    if(!button||!window.matchMedia?.('(max-width: 820px)').matches)return;
    if(button.dataset.directChatControl==='1')return;
    e.preventDefault();
    e.stopPropagation();
    if(button.id==='dm-minimize')toggleChatMinimize();
    else closeChatWindow();
  },true);
}
function pinChatToLatest(root=ensureChatWindow()){
  const log=root?.querySelector?.('#dm-log')||$('#dm-log');
  if(!log)return;
  let active=true;
  const stick=()=>{
    if(!active)return;
    log.scrollTop=log.scrollHeight;
  };
  stick();
  queueMicrotask(stick);
  requestAnimationFrame(()=>requestAnimationFrame(stick));
  [40,120,280,650,1000].forEach(ms=>setTimeout(stick,ms));
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(stick):null;
  observer?.observe(log);
  log.querySelectorAll('img,audio').forEach(media=>{
    const event=media.tagName==='IMG'?'load':'loadedmetadata';
    media.addEventListener(event,stick,{once:true});
  });
  const release=()=>{
    active=false;
    observer?.disconnect();
    log.removeEventListener('wheel',release);
    log.removeEventListener('pointerdown',release);
    log.removeEventListener('touchstart',release);
  };
  log.addEventListener('wheel',release,{once:true,passive:true});
  log.addEventListener('pointerdown',release,{once:true,passive:true});
  log.addEventListener('touchstart',release,{once:true,passive:true});
  setTimeout(release,1300);
}
function installChatScrollContainment(win){
  if(!win)return;
  win.onwheel=e=>{
    const scrollable=e.target.closest('#dm-log,.dm-options-menu,.dm-emoticon-palette');
    if(!scrollable){e.stopPropagation();return;}
    const canScroll=scrollable.scrollHeight>scrollable.clientHeight+1;
    if(!canScroll){e.preventDefault();e.stopPropagation();return;}
    const atTop=scrollable.scrollTop<=0;
    const atBottom=scrollable.scrollTop+scrollable.clientHeight>=scrollable.scrollHeight-1;
    if((e.deltaY<0&&atTop)||(e.deltaY>0&&atBottom))e.preventDefault();
    e.stopPropagation();
  };
}
async function refreshChatWindow(){
  if(!state.chatWindowOpen||!state.directPeerId)return;
  const minimized=state.chatWindowMinimized;
  await openChatWindow(state.directPeerId,{keepMinimized:true});
  state.chatWindowMinimized=minimized;
  ensureChatWindow().classList.toggle('minimized',minimized);
  applyChatGeometry();
}
function toggleChatMinimize(){
  if(!state.chatWindowOpen)return;
  setChatOptionsOpen(false);
  state.chatWindowMinimized=!state.chatWindowMinimized;
  const win=ensureChatWindow();
  win.classList.toggle('minimized',state.chatWindowMinimized);
  const button=$('#dm-minimize');
  if(button){button.textContent=state.chatWindowMinimized?'↥':'_';button.title=state.chatWindowMinimized?'Restaurar':'Minimizar';}
  if(!state.chatWindowMinimized){
    clearTimeout(state.incomingMessagePulseTimer);
    win.classList.remove('incoming-pulse');
    if(state.directPeerId){
      const readNow=new Date().toISOString();
      supabase.from('direct_messages').update({read_at:readNow,delivered_at:readNow})
        .eq('sender_id',state.directPeerId).eq('recipient_id',state.profile.id).is('read_at',null).then(()=>{});
      profileById(state.directPeerId).then(updateChatPeerHeader);
    }
  }
  applyChatGeometry();
  if(!state.chatWindowMinimized)setTimeout(()=>$('#dm-input')?.focus(),80);
}
function autoMinimizeChat(){
  if(!state.chatWindowOpen||state.chatWindowMinimized)return;
  state.chatWindowMinimized=true;
  const win=ensureChatWindow();
  win.classList.add('minimized');
  const button=$('#dm-minimize');
  if(button){button.textContent='↥';button.title='Restaurar';}
  applyChatGeometry();
}
function closeChatWindow(silent=false){
  setChatOptionsOpen(false);
  clearDirectAttachmentPreview();
  if(state.voiceRecorder||state.voicePendingStart)cancelVoiceRecording(true);
  clearTimeout(state.incomingMessagePulseTimer);
  state.incomingMessagePulseTimer=null;
  const win=$('#dm-floating-window');
  win?.querySelectorAll('.dm-voice-audio[data-voice-object-url]').forEach(audio=>{try{URL.revokeObjectURL(audio.dataset.voiceObjectUrl);}catch{}});
  sendTypingState(false);
  clearTimeout(state.typingTimer);state.typingTimer=null;state.typingPeerId=null;state.replyingTo=null;
  state.chatWindowOpen=false;state.chatWindowMinimized=false;state.directPeerId=null;
  if(win){win.classList.remove('incoming-pulse');win.classList.add('hidden');}
  try{window.dispatchEvent(new CustomEvent('avesso:chat-closed'));}catch{}
  if(!silent)toast('Conversa fechada. Nenhum “tchau” automático foi enviado.');
}
function triggerScreenNudge(){
  const root=document.documentElement;
  root.classList.remove('msn-screen-nudge');
  void root.offsetWidth;
  root.classList.add('msn-screen-nudge');
  setTimeout(()=>root.classList.remove('msn-screen-nudge'),1250);
}
function triggerChatNudge(peerId){
  if(!state.chatWindowOpen||state.directPeerId!==peerId)return;
  const win=ensureChatWindow();win.classList.remove('nudge');void win.offsetWidth;win.classList.add('nudge');setTimeout(()=>win.classList.remove('nudge'),1100);
}
async function receiveAttention(peerId,message=null){
  if(!peerId)return;
  const alreadyOpen=state.chatWindowOpen&&state.directPeerId===peerId;
  if(!alreadyOpen)await openChatWindow(peerId,{keepMinimized:false});
  else if(message)appendDirectMessage(message);
  state.chatWindowMinimized=false;
  state.chatMaximized=false;
  const win=ensureChatWindow();
  win.classList.remove('minimized','hidden','docked-minimized','maximized');
  win.style.zIndex='12550';
  applyChatGeometry();
  pinChatToLatest(win);
  if(message?.id&&!document.hidden)markDirectRead(message.id);
  triggerChatNudge(peerId);
  playUiSound('attention');
  if(document.hidden||!document.hasFocus()){
    state.pendingAttentionPeerId=peerId;
    return;
  }
  triggerScreenNudge();
  setTimeout(()=>{if(win)win.style.removeProperty('z-index');},1800);
}
async function sendDirectMessage(e){
  e?.preventDefault();
  const input=$('#dm-input');const body=input?.value.trim()||'';
  if(!body||!state.directPeerId)return;
  const peerId=state.directPeerId;
  if(state.editingMessage){
    const id=state.editingMessage.id;
    const {error}=await supabase.from('direct_messages').update({body,edited_at:new Date().toISOString()})
      .eq('id',id).eq('sender_id',state.profile.id);
    if(error)return toast('A edição não atravessou o fio.');
    state.editingMessage=null;state.replyingTo=null;
    input.value='';renderDmReplyComposer();syncDmComposerAction();
    await refreshDirectMessageBubble(id);
    return;
  }
  input.value='';syncDmComposerAction();
  const replyTo=state.replyingTo?.id||null;
  const optimisticId='local-'+crypto.randomUUID();
  const optimistic={
    id:optimisticId,
    sender_id:state.profile.id,
    recipient_id:peerId,
    body,
    message_kind:'text',
    created_at:new Date().toISOString(),
    read_at:null,
    reply_to_id:replyTo,
    reply_to:state.replyingTo?{id:state.replyingTo.id,body:state.replyingTo.body,message_kind:state.replyingTo.message_kind,deleted_at:state.replyingTo.deleted_at}:null,
    reactions:[]
  };
  if(state.chatWindowOpen&&state.directPeerId===peerId)appendDirectMessage(optimistic);
  const {data,error}=await supabase.from('direct_messages')
    .insert({sender_id:state.profile.id,recipient_id:peerId,body,message_kind:'text',reply_to_id:replyTo})
    .select('*').single();
  if(error){
    document.querySelector(`[data-dm-id="${CSS.escape(optimisticId)}"]`)?.remove();
    input.value=body;syncDmComposerAction();
    return toast(error.code==='P0001'?'Você está enviando rápido demais. Espere um pouco.':'A mensagem não atravessou o fio. Confirme que vocês ainda são amigos.');
  }
  const hydrated=(await hydrateDirectMessages([data]))[0]||data;
  if(state.chatWindowOpen&&state.directPeerId===peerId)appendDirectMessage(hydrated,{replaceId:optimisticId});
  state.replyingTo=null;renderDmReplyComposer();
  sendTypingState(false);
  dispatchPush('message',data.id);
}
async function sendAttention(){
  if(!state.directPeerId)return;
  const peerId=state.directPeerId;
  const body=`${state.profile.display_name} chamou sua atenção. A internet acaba de voltar para 2006.`;
  const {data,error}=await supabase.from('direct_messages')
    .insert({sender_id:state.profile.id,recipient_id:peerId,body,message_kind:'attention'})
    .select('*').single();
  if(error)return toast('Nem chamar atenção chamou atenção.');
  if(state.chatWindowOpen&&state.directPeerId===peerId)appendDirectMessage(data);
  dispatchPush('message',data.id);
  playUiSound('attention');
  const button=$('#dm-attention');
  if(button){button.classList.remove('sent');void button.offsetWidth;button.classList.add('sent');setTimeout(()=>button.classList.remove('sent'),450);}
}
function clearDirectAttachmentPreview(){
  const preview=$('#dm-attachment-preview');
  const url=preview?.dataset?.objectUrl;
  if(url){try{URL.revokeObjectURL(url);}catch{}}
  preview?.remove();
  const input=$('#dm-file-input');if(input)input.value='';
}
function showDirectAttachmentPreview(file){
  if(!file)return;
  clearDirectAttachmentPreview();
  const body=$('.dm-window-body');if(!body)return;
  const preview=document.createElement('section');
  preview.id='dm-attachment-preview';
  preview.className='dm-attachment-preview';
  const isImage=file.type.startsWith('image/');
  const url=isImage?URL.createObjectURL(file):'';
  if(url)preview.dataset.objectUrl=url;
  preview.innerHTML=`<div class="dm-attachment-preview-main">${isImage?`<img src="${escapeAttr(url)}" alt="Prévia do arquivo">`:'<span class="dm-attachment-file-icon">▤</span>'}<div><b>${escapeHtml(file.name||'arquivo')}</b><small>${Math.max(1,Math.ceil(file.size/1024))} KB · ${escapeHtml(file.type||'arquivo')}</small></div></div><div class="dm-attachment-preview-actions"><button type="button" id="dm-attachment-cancel">cancelar</button><button type="button" id="dm-attachment-send">enviar</button></div>`;
  const tools=$('.dm-tools');
  body.insertBefore(preview,tools||$('#dm-form'));
  $('#dm-attachment-cancel').onclick=clearDirectAttachmentPreview;
  $('#dm-attachment-send').onclick=async()=>{
    const button=$('#dm-attachment-send');if(button){button.disabled=true;button.textContent='enviando...';}
    await sendDirectAttachment(file);
    clearDirectAttachmentPreview();
  };
}
async function sendDirectAttachment(file,{recipientId=state.directPeerId,voiceDuration=0,optimisticId=null,optimisticUrl=null}={}){
  if(!recipientId||!file)return;
  if(/^image\/(jpeg|png|webp)$/i.test(file.type||''))file=await compressImageFile(file,{maxEdge:1600,quality:.82});
  const clearOptimistic=()=>{
    if(optimisticId)document.querySelector(`[data-dm-id="${CSS.escape(String(optimisticId))}"]`)?.remove();
    if(optimisticUrl)URL.revokeObjectURL(optimisticUrl);
  };
  if(file.size>10*1024*1024){clearOptimistic();return toast('Até 10 MB por arquivo. A nostalgia não inclui conexão discada real.');}
  const allowed=/^(image\/(jpeg|png|webp|gif)|audio\/(webm|ogg|mp4|mpeg|wav|x-wav|aac|x-m4a)|application\/pdf|text\/plain|application\/(zip|x-zip-compressed)|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/i.test(file.type||'');
  if(!allowed){clearOptimistic();return toast('Formato não aceito nessa conversa.');}
  const path=`${state.profile.id}/${recipientId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const {error:upErr}=await supabase.storage.from('avesso-chat').upload(path,file,{cacheControl:'86400',upsert:false,contentType:file.type});
  if(upErr){clearOptimistic();return toast('O arquivo caiu no chão antes de chegar.');}
  const kind=file.type.startsWith('image/')?'image':file.type.startsWith('audio/')?'audio':'file';
  const body=kind==='audio'?`Mensagem de voz${voiceDuration?' · '+voiceDuration+'s':''}`:file.name;
  const {data,error}=await supabase.from('direct_messages')
    .insert({sender_id:state.profile.id,recipient_id:recipientId,body,message_kind:kind,attachment_path:path,attachment_name:file.name,attachment_type:file.type,attachment_size:file.size,reply_to_id:state.replyingTo?.id||null})
    .select('*').single();
  if(error){
    await supabase.storage.from('avesso-chat').remove([path]);
    clearOptimistic();
    return toast(error.code==='P0001'?'Você está enviando rápido demais. Espere um pouco.':'O banco recusou o pacote. Elegante.');
  }
  const hydrated=(await hydrateDirectMessages([data]))[0]||data;
  if(state.chatWindowOpen&&state.directPeerId===recipientId){
    if(optimisticId)appendDirectMessage(hydrated,{replaceId:optimisticId});
    else appendDirectMessage(hydrated);
  }
  state.replyingTo=null;renderDmReplyComposer();
  dispatchPush('message',data.id);
  if(optimisticUrl)setTimeout(()=>URL.revokeObjectURL(optimisticUrl),500);
}
function restoreChatWindowInstant(){
  if(!state.chatWindowOpen)return false;
  state.chatWindowMinimized=false;
  const win=ensureChatWindow();
  win.classList.remove('minimized','docked-minimized','hidden','incoming-pulse');
  const button=$('#dm-minimize');
  if(button){button.textContent='_';button.title='Minimizar';}
  applyChatGeometry();
  requestAnimationFrame(()=>{
    const log=$('#dm-log');if(log)log.scrollTop=log.scrollHeight;
    $('#dm-input')?.focus();
  });
  return true;
}
function openQuickFriendChat(peerId){
  if(!peerId)return;
  if(state.chatWindowOpen&&state.directPeerId===peerId){
    restoreChatWindowInstant();
    profileById(peerId).then(updateChatPeerHeader);
    return;
  }
  openChatWindow(peerId,{keepMinimized:false,markRead:true});
}
if(!window.__avessoDesktopChatRestoreBound){
  window.__avessoDesktopChatRestoreBound=true;
  window.addEventListener('avesso:desktop-open-chat',event=>{
    const peerId=event.detail?.peerId;
    if(peerId)openQuickFriendChat(peerId);
  });
}
function openFriendChat(peerId){
  state.tab='messages';bumpView();applyAppTabLayout();
  document.querySelectorAll('[data-app-tab]').forEach(x=>x.classList.toggle('active',x.dataset.appTab==='messages'));
  renderMessagesPage().then(()=>openChatWindow(peerId));
}
function openWallpaperDialog(target){
  state.wallpaperTarget=target;
  const grid=$('#wallpaper-modal-grid');
  const current=target==='profile'?state.profile.profile_wallpaper:state.profile.app_wallpaper;
  $('#wallpaper-dialog-title').textContent=target==='profile'?'Fundo do Meu Canto':'Fundo geral do AVESSO';
  grid.innerHTML=WALLPAPER_OPTIONS.map(([slug,name,tag])=>`<button class="wallpaper-choice ${slug===current?'active':''}" data-wallpaper="${slug}"><img src="${wallpaperUrl(slug)}" alt=""><b>${escapeHtml(name)}</b><small>${escapeHtml(tag)}</small></button>`).join('');
  $$('[data-wallpaper]').forEach(b=>b.onclick=()=>saveWallpaper(target,b.dataset.wallpaper));
  openCompatDialog($('#wallpaper-dialog'));
}
async function saveWallpaper(target,slug){
  if(!WALLPAPER_OPTIONS.some(x=>x[0]===slug))return;
  const column=target==='profile'?'profile_wallpaper':'app_wallpaper';
  const {data,error}=await supabase.from('profiles').update({[column]:slug,updated_at:new Date().toISOString()}).eq('id',state.profile.id).select().single();
  if(error)return toast('O papel de parede se recusou a colar na parede.');
  state.profile=data;
  applyAppWallpaper();
  closeCompatDialog($('#wallpaper-dialog'));
  renderProfile();
  toast(target==='profile'?'Seu Canto ganhou cenário novo.':'O AVESSO trocou de cenário. A realidade continua em beta.');
}

async function loadFriendPanel(){
  const host=$('#friends-panel'); if(!host||!state.profile)return;
  const {data:rels}=await supabase.from('friendships').select('*')
    .or(`requester_id.eq.${state.profile.id},addressee_id.eq.${state.profile.id}`)
    .order('created_at',{ascending:false});
  const list=rels||[];
  const ids=[...new Set(list.flatMap(r=>[r.requester_id,r.addressee_id]).filter(id=>id!==state.profile.id))];
  let profiles={};
  if(ids.length){
    const {data:ps}=await supabase.from('profiles').select('id,display_name,handle,avatar_url,status_message,presence_mode,last_seen,online_until').in('id',ids);
    profiles=Object.fromEntries((ps||[]).map(p=>[p.id,p]));
  }
  const incoming=list.filter(r=>r.status==='pending'&&r.addressee_id===state.profile.id);
  const outgoing=list.filter(r=>r.status==='pending'&&r.requester_id===state.profile.id);
  const accepted=list.filter(r=>r.status==='accepted');
  const card=(p,extra='')=>`<div class="friend-row"><button class="friend-avatar" data-profile-id="${p.id}">${avatarHtml(p.avatar_url,p.display_name)}</button><div><button class="user-link" data-profile-id="${p.id}">${identityNameHtml(p.id,p.display_name)}</button><small>@${escapeHtml(p.handle)} ${p.status_message?'· '+escapeHtml(p.status_message):''}</small></div>${extra}</div>`;
  host.innerHTML=`
    <div class="friend-section"><h3>Pedidos recebidos <b>${incoming.length}</b></h3>${incoming.map(r=>{const p=profiles[r.requester_id];return p?card(p,`<div class="friend-actions"><button data-friend-accept="${r.id}">aceitar</button><button data-friend-decline="${r.id}">recusar</button></div>`):''}).join('')||'<p>Ninguém batendo na porta. Paz temporária.</p>'}</div>
    <div class="friend-section"><h3>Amigos <b>${accepted.length}</b></h3>${accepted.map(r=>{const id=r.requester_id===state.profile.id?r.addressee_id:r.requester_id;const p=profiles[id];return p?card(p,`<div class="friend-actions"><button data-friend-chat="${id}">mensagem</button><button data-friend-remove="${r.id}">remover</button></div>`):''}).join('')||'<p>Lista vazia. O MSN também começou assim.</p>'}</div>
    ${outgoing.length?`<div class="friend-section"><h3>Convites enviados <b>${outgoing.length}</b></h3>${outgoing.map(r=>{const p=profiles[r.addressee_id];return p?card(p,'<span class="pending-chip">pendente</span>'):''}).join('')}</div>`:''}`;
  $$('[data-friend-accept]').forEach(b=>b.onclick=()=>answerFriendRequest(b.dataset.friendAccept,true));
  $$('[data-friend-decline]').forEach(b=>b.onclick=()=>answerFriendRequest(b.dataset.friendDecline,false));
  document.querySelectorAll('[data-friend-remove]').forEach(b=>b.onclick=()=>removeFriendship(b.dataset.friendRemove));
  document.querySelectorAll('[data-friend-chat]').forEach(b=>b.onclick=()=>openFriendChat(b.dataset.friendChat));
  bindProfileLinks();
}
async function answerFriendRequest(id,accept){
  let result;
  if(accept)result=await supabase.from('friendships').update({status:'accepted',updated_at:new Date().toISOString()}).eq('id',id).select().single();
  else result=await supabase.from('friendships').delete().eq('id',id).select().single();
  if(result.error)return toast('A amizade tropeçou na burocracia.');
  if(accept&&result.data){
    const peerId=result.data.requester_id===state.profile.id?result.data.addressee_id:result.data.requester_id;
    const peer=await profileById(peerId);
    if(peer)state.friendPresence[peer.id]=cachedPresenceEntry(peer);
  }
  toast(accept?'Amizade aceita. Nenhum algoritmo comemorou.':'Pedido recusado. A civilização continua.');
  await primeFriendPresenceCache();
  loadFriendPanel();
}
async function removeFriendship(id){
  if(!confirm('Remover esta amizade? Sem discurso de despedida obrigatório.'))return;
  const {error}=await supabase.from('friendships').delete().eq('id',id);
  if(error)return toast('Não foi possível remover agora.');
  toast('Amizade removida.');
  await primeFriendPresenceCache();
  loadFriendPanel();
}
function openAvatarDialog(){
  const grid=$('#avatar-modal-grid');
  grid.innerHTML=AVATAR_OPTIONS.map(([label,url,kind])=>`<button class="avatar-choice-modal ${state.profile.avatar_url===url?'active':''}" data-avatar-url="${escapeAttr(url)}"><img src="${escapeAttr(avatarAssetUrl(url))}" alt="${escapeAttr(label)}"><b>${label}</b><small>${kind}</small></button>`).join('');
  $$('[data-avatar-url]').forEach(b=>b.onclick=()=>saveAvatar(b.dataset.avatarUrl));
  openCompatDialog($('#avatar-dialog'));
}
async function saveProfileSettings(){
  const display_name=String($('#profile-display-name').value||'').replace(/[\u0000-\u001F\u007F]/g,'').trim().slice(0,80);
  const bio=String($('#profile-bio').value||'').slice(0,300);
  const status_message=String($('#profile-status').value||'').slice(0,140);
  if(!display_name)return toast('Seu nome pode ser estranho. Só não pode ser vazio.');
  const {data,error}=await supabase.from('profiles').update({display_name,bio,status_message,updated_at:new Date().toISOString()}).eq('id',state.profile.id).select().single();
  if(error)return toast('O perfil resistiu à mudança. Tente novamente.');
  state.profile=data;
  await supabase.auth.updateUser({data:{display_name}}).catch(()=>{});
  $('#nav-name').innerHTML=identityNameHtml(data.id,data.display_name,'nav-identity-name'); renderNavAvatar();
  toast('Seu Canto foi atualizado. Identidade salva sem pedir aprovação do algoritmo.');
  renderProfile();
}
async function changePassword(){
  const password=$('#profile-password').value;
  const confirmPassword=$('#profile-password-confirm').value;
  if(password.length<8)return toast('Use pelo menos 8 caracteres. O 404 não precisa de ajuda.');
  if(password!==confirmPassword)return toast('As duas senhas discordaram publicamente.');
  const {error}=await supabase.auth.updateUser({password});
  if(error)return toast(humanError(error.message));
  $('#profile-password').value='';$('#profile-password-confirm').value='';
  toast('Senha alterada. A antiga pode se aposentar em paz.');
}
function albumReactionButtons(photoId,reactions=[]){
  const rs=reactions.filter(r=>r.photo_id===photoId);
  return PHOTO_REACTIONS.map(([id,icon,label])=>{
    const rows=rs.filter(r=>r.reaction===id);
    const active=rows.some(r=>r.user_id===state.profile.id);
    return `<button class="photo-reaction ${active?'active':''}" data-photo-react="${photoId}" data-reaction="${id}">${icon} ${label}${rows.length?` <b>${rows.length}</b>`:''}</button>`;
  }).join('');
}
function renderAlbumPhotos(host,photos,userId,editable,reactions=[]){
  if(!host)return;
  host.dataset.albumUser=userId;
  host.innerHTML=photos.map((photo,index)=>`<article class="album-photo" data-album-photo="${photo.id}">
    <button class="album-photo-open" type="button" data-photo-open="${photo.id}" aria-label="Abrir foto e conversa"><img src="${escapeAttr(photo._url)}" alt="${escapeAttr(photo.caption||'Foto do álbum')}" loading="${index<10?'eager':'lazy'}" decoding="async" fetchpriority="${index<4?'high':'auto'}"></button>
    <div class="album-photo-meta"><p data-photo-caption="${photo.id}">${escapeHtml(photo.caption||'sem legenda. corajoso.')}</p><small>${ago(photo.created_at)}</small></div>
    <div class="photo-reactions" data-photo-reactions="${photo.id}">${albumReactionButtons(photo.id,reactions)}</div>
    ${editable?`<div class="album-owner-actions"><button data-photo-edit="${photo.id}">editar legenda</button><button class="album-delete" data-photo-delete="${photo.id}" data-storage-path="${escapeAttr(photo.storage_path)}">apagar foto</button></div><div class="album-caption-edit hidden" data-photo-edit-panel="${photo.id}"><input maxlength="180" value="${escapeAttr(photo.caption||'')}" placeholder="legenda"><div><button data-photo-save="${photo.id}">salvar</button><button data-photo-cancel="${photo.id}">cancelar</button></div></div>`:''}
  </article>`).join('')||'<p class="album-empty">Álbum vazio. Nenhuma lembrança foi monetizada.</p>';
  host.querySelectorAll('[data-photo-open]').forEach(b=>b.onclick=()=>openAlbumPhotoViewer(b.dataset.photoOpen));
  host.querySelectorAll('[data-photo-react]').forEach(b=>b.onclick=()=>togglePhotoReaction(b.dataset.photoReact,b.dataset.reaction,userId,editable));
  host.querySelectorAll('[data-photo-delete]').forEach(b=>b.onclick=()=>deleteAlbumPhoto(b.dataset.photoDelete,b.dataset.storagePath));
  host.querySelectorAll('[data-photo-edit]').forEach(b=>b.onclick=()=>host.querySelector(`[data-photo-edit-panel="${b.dataset.photoEdit}"]`)?.classList.remove('hidden'));
  host.querySelectorAll('[data-photo-cancel]').forEach(b=>b.onclick=()=>host.querySelector(`[data-photo-edit-panel="${b.dataset.photoCancel}"]`)?.classList.add('hidden'));
  host.querySelectorAll('[data-photo-save]').forEach(b=>b.onclick=()=>saveAlbumPhotoCaption(b.dataset.photoSave));
}
function updateAlbumReactions(host,photos,reactions,userId,editable){
  if(!host||host.dataset.albumUser!==userId)return;
  photos.forEach(photo=>{
    const box=host.querySelector(`[data-photo-reactions="${CSS.escape(photo.id)}"]`);
    if(box)box.innerHTML=albumReactionButtons(photo.id,reactions);
  });
  host.querySelectorAll('[data-photo-react]').forEach(b=>b.onclick=()=>togglePhotoReaction(b.dataset.photoReact,b.dataset.reaction,userId,editable));
}
async function loadAlbum(userId,editable=false){
  const host=$(editable?'#profile-album':'#public-album');if(!host)return;
  const cached=state.albumDataCache[userId];
  if(cached?.photos?.length)renderAlbumPhotos(host,cached.photos,userId,editable,cached.reactions||[]);
  const {data:photos,error}=await supabase.from('profile_photos').select('*').eq('user_id',userId).order('created_at',{ascending:false}).limit(60);
  if(error){if(!cached)host.innerHTML='<p>O álbum caiu atrás do servidor.</p>';return;}
  if(!host.isConnected)return;
  const albumPhotos=(photos||[]).map(photo=>({...photo,_url:publicAlbumUrl(photo.storage_path)}));
  warmAlbumImages(albumPhotos.map(photo=>photo._url));
  renderAlbumPhotos(host,albumPhotos,userId,editable,cached?.reactions||[]);
  state.albumDataCache[userId]={photos:albumPhotos,reactions:cached?.reactions||[]};
  const ids=albumPhotos.map(p=>p.id);
  if(!ids.length){state.albumDataCache[userId]={photos:albumPhotos,reactions:[]};return;}
  const r=await supabase.from('photo_reactions').select('*').in('photo_id',ids);
  const reactions=r.data||[];
  state.albumDataCache[userId]={photos:albumPhotos,reactions};
  updateAlbumReactions(host,albumPhotos,reactions,userId,editable);
}
async function uploadAlbumPhoto(){
  let file=$('#album-file')?.files?.[0];if(!file)return toast('Escolha uma foto primeiro. A telepatia continua em beta.');
  if(file.size>8*1024*1024)return toast('A foto precisa ter até 8 MB.');
  if(!/^image\/(jpeg|png|webp|gif)$/i.test(file.type))return toast('Use JPG, PNG, WEBP ou GIF.');
  if(file.type!=='image/gif')file=await compressImageFile(file,{maxEdge:1800,quality:.84});
  const caption=String($('#album-caption').value||'').slice(0,180);
  const path=`${state.profile.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const btn=$('#album-upload');btn.disabled=true;btn.textContent='otimizando e enviando...';
  const {error:upErr}=await supabase.storage.from('avesso-albums').upload(path,file,{cacheControl:'31536000',upsert:false,contentType:file.type});
  if(upErr){btn.disabled=false;btn.textContent='adicionar foto';return toast('A foto não conseguiu entrar no álbum.');}
  const {error}=await supabase.from('profile_photos').insert({user_id:state.profile.id,storage_path:path,caption});
  btn.disabled=false;btn.textContent='adicionar foto';
  if(error){await supabase.storage.from('avesso-albums').remove([path]);return rateLimitToast(error,'A foto chegou, o álbum fingiu que não conhece.');}
  $('#album-file').value='';$('#album-caption').value='';delete state.albumDataCache[state.profile.id];toast('Foto adicionada. Nenhum filtro de pôr do sol obrigatório.');loadAlbum(state.profile.id,true);
}
async function saveAlbumPhotoCaption(id){
  const panel=document.querySelector(`[data-photo-edit-panel="${CSS.escape(id)}"]`);
  const caption=String(panel?.querySelector('input')?.value||'').trim().slice(0,180);
  const {error}=await supabase.from('profile_photos').update({caption}).eq('id',id).eq('user_id',state.profile.id);
  if(error)return toast('A legenda se recusou a mudar.');
  delete state.albumDataCache[state.profile.id];
  toast('Legenda atualizada.');
  loadAlbum(state.profile.id,true);
}
async function deleteAlbumPhoto(id,path){
  if(!confirm('Apagar esta foto do seu Canto?'))return;
  const {error}=await supabase.from('profile_photos').delete().eq('id',id).eq('user_id',state.profile.id);
  if(error)return toast('A foto se recusou a desaparecer.');
  if(path)await supabase.storage.from('avesso-albums').remove([path]);
  delete state.albumDataCache[state.profile.id];
  loadAlbum(state.profile.id,true);
}
async function togglePhotoReaction(photoId,reaction,userId,editable){
  if(!PHOTO_REACTIONS.some(x=>x[0]===reaction))return;
  const {data:existing}=await supabase.from('photo_reactions').select('reaction').eq('photo_id',photoId).eq('user_id',state.profile.id).maybeSingle();
  if(existing?.reaction===reaction)await supabase.from('photo_reactions').delete().eq('photo_id',photoId).eq('user_id',state.profile.id);
  else{
    await supabase.from('photo_reactions').upsert({photo_id:photoId,user_id:state.profile.id,reaction},{onConflict:'photo_id,user_id'});
    dispatchPush('photo_reaction',photoId);
  }
  delete state.albumDataCache[userId];
  loadAlbum(userId,editable);
}
function ensureImageViewer(){
  let dialog=$('#avesso-image-viewer');
  if(dialog)return dialog;
  dialog=document.createElement('dialog');
  dialog.id='avesso-image-viewer';
  dialog.className='avesso-image-viewer';
  dialog.innerHTML='<button class="image-viewer-close" type="button" aria-label="Fechar">×</button><div id="image-viewer-content"></div>';
  document.body.appendChild(dialog);
  dialog.querySelector('.image-viewer-close').onclick=()=>closeCompatDialog(dialog);
  dialog.addEventListener('click',e=>{if(e.target===dialog)closeCompatDialog(dialog);});
  return dialog;
}
function imageViewerCommentHtml(row,ownerId=''){
  const canDelete=row.user_id===state.profile?.id||ownerId===state.profile?.id;
  return '<article class="image-viewer-comment">'+
    '<span class="mini-avatar">'+avatarHtml(row.author?.avatar_url,row.author?.display_name||'?')+'</span>'+
    '<div><header><button class="user-link" data-profile-id="'+escapeAttr(row.user_id)+'">'+identityNameHtml(row.user_id,row.author?.display_name||'alguém')+'</button>'+
    '<small>@'+escapeHtml(row.author?.handle||'...')+' · '+ago(row.created_at)+'</small></header>'+
    '<p>'+escapeHtml(row.body)+'</p>'+
    (canDelete?'<button class="image-comment-delete" data-photo-comment-delete="'+escapeAttr(row.id)+'" data-photo-comment-photo="'+escapeAttr(row.photo_id)+'">apagar</button>':'')+
    '</div></article>';
}
async function loadPhotoViewerData(photoId){
  const {data:photo,error}=await supabase.from('profile_photos').select('*').eq('id',photoId).maybeSingle();
  if(error||!photo)return null;
  const [ownerRes,commentsRes,reactionsRes]=await Promise.all([
    supabase.from('profiles').select('id,display_name,handle,avatar_url').eq('id',photo.user_id).maybeSingle(),
    supabase.from('photo_comments').select('id,photo_id,user_id,body,created_at,edited_at').eq('photo_id',photoId).order('created_at',{ascending:true}),
    supabase.from('photo_reactions').select('photo_id,user_id,reaction,created_at').eq('photo_id',photoId)
  ]);
  const comments=commentsRes.data||[];
  const ids=[...new Set(comments.map(x=>x.user_id).filter(Boolean))];
  let profiles={};
  if(ids.length){
    const {data}=await supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',ids);
    profiles=Object.fromEntries((data||[]).map(x=>[x.id,x]));
  }
  return{
    photo:{...photo,_url:publicAlbumUrl(photo.storage_path)},
    owner:ownerRes.data||{},
    comments:comments.map(x=>({...x,author:profiles[x.user_id]||{}})),
    reactions:reactionsRes.data||[]
  };
}
async function openAlbumPhotoViewer(photoId){
  if(!photoId)return;
  const dialog=ensureImageViewer();
  const host=$('#image-viewer-content');
  host.innerHTML='<div class="image-viewer-loading">abrindo pixels...</div>';
  if(!dialog.open)openCompatDialog(dialog);
  const data=await loadPhotoViewerData(photoId);
  if(!data){host.innerHTML='<div class="image-viewer-error">A foto sumiu atrás do servidor.</div>';return;}
  const photo=data.photo,owner=data.owner,comments=data.comments,reactions=data.reactions;
  const reactionButtons=PHOTO_REACTIONS.map(([id,icon,label])=>{
    const rows=reactions.filter(x=>x.reaction===id);
    const active=rows.some(x=>x.user_id===state.profile.id);
    return '<button class="'+(active?'active':'')+'" data-viewer-photo-react="'+id+'" data-photo-id="'+photo.id+'"><span>'+icon+'</span>'+escapeHtml(label)+(rows.length?' <b>'+rows.length+'</b>':'')+'</button>';
  }).join('');
  host.innerHTML='<section class="image-viewer-grid">'+
    '<div class="image-viewer-stage"><img src="'+escapeAttr(photo._url)+'" alt="'+escapeAttr(photo.caption||'Foto do álbum')+'"></div>'+
    '<aside class="image-viewer-social">'+
      '<header class="image-viewer-owner"><span class="mini-avatar">'+avatarHtml(owner.avatar_url,owner.display_name||'?')+'</span><div>'+
      '<button class="user-link" data-profile-id="'+escapeAttr(owner.id||photo.user_id)+'">'+identityNameHtml(owner.id||photo.user_id,owner.display_name||'alguém')+'</button>'+
      '<small>@'+escapeHtml(owner.handle||'...')+' · '+ago(photo.created_at)+'</small></div></header>'+
      '<p class="image-viewer-caption">'+escapeHtml(photo.caption||'sem legenda. corajoso.')+'</p>'+
      '<div class="image-viewer-actions"><button class="turn-feed-button" data-viewer-turn-photo="'+photo.id+'">↻ virar no feed</button></div>'+
      '<div class="image-viewer-reactions">'+reactionButtons+'</div>'+
      '<section class="image-viewer-comments"><header><b>CONVERSA // '+comments.length+'</b><small>comentários sem pódio</small></header>'+
      '<div class="image-viewer-comment-list">'+(comments.map(c=>imageViewerCommentHtml(c,photo.user_id)).join('')||'<p class="image-viewer-empty">Ninguém comentou. A imagem sobreviveu.</p>')+'</div></section>'+
      '<form id="photo-viewer-comment-form" class="image-viewer-comment-form"><textarea maxlength="420" placeholder="comente a imagem..."></textarea><button type="submit">comentar</button></form>'+
    '</aside></section>';
  bindProfileLinks();
  host.querySelectorAll('[data-viewer-photo-react]').forEach(b=>b.onclick=()=>toggleViewerPhotoReaction(photo.id,b.dataset.viewerPhotoReact));
  host.querySelector('[data-viewer-turn-photo]')?.addEventListener('click',()=>turnPhotoToFeed(photo.id));
  host.querySelector('#photo-viewer-comment-form')?.addEventListener('submit',e=>{e.preventDefault();sendPhotoViewerComment(photo.id);});
  host.querySelectorAll('[data-photo-comment-delete]').forEach(b=>b.onclick=()=>deletePhotoViewerComment(b.dataset.photoCommentDelete,b.dataset.photoCommentPhoto));
}
async function sendPhotoViewerComment(photoId){
  const form=$('#photo-viewer-comment-form'),input=form?.querySelector('textarea');
  const body=String(input?.value||'').trim();
  if(body.length<2)return toast('Comentário curto demais até para 56K.');
  const {data:commentRow,error}=await supabase.from('photo_comments').insert({photo_id:photoId,user_id:state.profile.id,body}).select('id').single();
  if(error)return state.suspended?toast('Sua conta está suspensa para novas interações.'):rateLimitToast(error,'O comentário caiu atrás da imagem.');
  dispatchPush('photo_comment',commentRow?.id);
  await openAlbumPhotoViewer(photoId);
}
async function deletePhotoViewerComment(commentId,photoId){
  if(!confirm('Apagar este comentário?'))return;
  const {error}=await supabase.from('photo_comments').delete().eq('id',commentId);
  if(error)return toast('O comentário se agarrou ao banco.');
  await openAlbumPhotoViewer(photoId);
}
async function toggleViewerPhotoReaction(photoId,reaction){
  const {data:existing}=await supabase.from('photo_reactions').select('reaction').eq('photo_id',photoId).eq('user_id',state.profile.id).maybeSingle();
  let result;
  if(existing?.reaction===reaction)result=await supabase.from('photo_reactions').delete().eq('photo_id',photoId).eq('user_id',state.profile.id);
  else result=await supabase.from('photo_reactions').upsert({photo_id:photoId,user_id:state.profile.id,reaction},{onConflict:'photo_id,user_id'});
  if(result.error)return state.suspended?toast('Sua conta está suspensa para novas interações.'):rateLimitToast(result.error,'A reação tropeçou.');
  if(existing?.reaction!==reaction)dispatchPush('photo_reaction',photoId);
  await openAlbumPhotoViewer(photoId);
}
async function turnPhotoToFeed(photoId){
  if(!photoId)return;
  const {data,error}=await supabase.rpc('virar_foto',{p_photo_id:photoId});
  if(error)return toast(state.suspended?'Sua conta está suspensa para novas publicações.':'Não foi possível virar esta foto no feed.');
  toast('Foto virada no feed. O original continua com crédito, como deveria.');
  trackAction('photo_turned','feed',{photo_id:photoId,post_id:data});
  if(isFeedTab())loadFeed();
  loadImpact();
}
async function turnPostToFeed(postId){
  if(!postId)return;
  const {data,error}=await supabase.rpc('virar_post',{p_post_id:postId});
  if(error)return toast(state.suspended?'Sua conta está suspensa para novas publicações.':'Não foi possível virar esta publicação.');
  toast('Publicação virada no feed. A origem ficou presa nela, sem truque de autoria.');
  trackAction('post_turned','feed',{source_post_id:postId,post_id:data});
  if(isFeedTab())loadFeed();
  loadImpact();
}
async function openFeedImageViewer(postId){
  if(!postId)return;
  const dialog=ensureImageViewer(),host=$('#image-viewer-content');
  host.innerHTML='<div class="image-viewer-loading">abrindo pixels...</div>';
  if(!dialog.open)openCompatDialog(dialog);
  const {data:post,error}=await supabase.from('feed_attention').select('*').eq('id',postId).maybeSingle();
  if(error||!post){host.innerHTML='<div class="image-viewer-error">A publicação não está mais disponível.</div>';return;}
  const imageUrl=post.image_url?postImageSrc(post.image_url):(post.reshare_photo_storage_path?publicAlbumUrl(post.reshare_photo_storage_path):'');
  if(!imageUrl){host.innerHTML='<div class="image-viewer-error">Essa publicação perdeu a imagem no caminho.</div>';return;}
  const thread=await loadThreadData([post]);
  const comments=thread.responses[post.id]||[];
  const reactions=thread.reactions[post.id]||[];
  const reactionButtons=ACID_REACTIONS.map(([id,icon,label])=>{
    const rows=reactions.filter(x=>x.reaction===id);
    const active=rows.some(x=>x.user_id===state.profile.id);
    return '<button class="'+(active?'active':'')+'" data-viewer-post-react="'+id+'"><span>'+icon+'</span>'+escapeHtml(label)+(rows.length?' <b>'+rows.length+'</b>':'')+'</button>';
  }).join('');
  const turned=post.reshare_author_id?
    '<div class="post-turned-badge"><span>↻ VIRADO DO AVESSO</span><b>original: @'+escapeHtml(post.reshare_author_handle||'alguém')+'</b><small>virado por @'+escapeHtml(post.author_handle||'alguém')+'</small></div>':'';
  const commentHtml=comments.map(c=>'<article class="image-viewer-comment"><span class="mini-avatar">'+avatarHtml(c.author?.avatar_url,c.author?.display_name||'?')+'</span><div><header><button class="user-link" data-profile-id="'+escapeAttr(c.author_id)+'">'+identityNameHtml(c.author_id,c.author?.display_name||'alguém')+'</button><small>@'+escapeHtml(c.author?.handle||'...')+' · '+ago(c.created_at)+'</small></header><p>'+escapeHtml(c.body)+'</p></div></article>').join('');
  host.innerHTML='<section class="image-viewer-grid">'+
    '<div class="image-viewer-stage"><img src="'+escapeAttr(imageUrl)+'" alt="Imagem da publicação"></div>'+
    '<aside class="image-viewer-social">'+
      '<header class="image-viewer-owner"><span class="mini-avatar">'+avatarHtml(post.author_avatar,post.author_name||'?')+'</span><div>'+
      '<button class="user-link" data-profile-id="'+post.author_id+'">'+escapeHtml(post.author_name||'alguém')+'</button><small>@'+escapeHtml(post.author_handle||'...')+' · '+ago(post.created_at)+'</small></div></header>'+
      turned+
      '<p class="image-viewer-caption">'+escapeHtml(post.body||'')+'</p>'+
      '<div class="image-viewer-actions"><button class="turn-feed-button" data-viewer-turn-post="'+post.id+'">↻ virar no feed</button></div>'+
      '<div class="image-viewer-reactions">'+reactionButtons+'</div>'+
      '<section class="image-viewer-comments"><header><b>CONVERSA // '+comments.length+'</b><small>sem algoritmo premiando interrupção</small></header><div class="image-viewer-comment-list">'+(commentHtml||'<p class="image-viewer-empty">Ainda sem comentários.</p>')+'</div></section>'+
      '<form id="post-viewer-comment-form" class="image-viewer-comment-form"><textarea maxlength="420" placeholder="entre na conversa..."></textarea><button type="submit">comentar</button></form>'+
    '</aside></section>';
  bindProfileLinks();
  host.querySelector('[data-viewer-turn-post]')?.addEventListener('click',()=>turnPostToFeed(post.id));
  host.querySelectorAll('[data-viewer-post-react]').forEach(b=>b.onclick=()=>toggleViewerPostReaction(post.id,b.dataset.viewerPostReact));
  host.querySelector('#post-viewer-comment-form')?.addEventListener('submit',e=>{e.preventDefault();sendPostViewerComment(post.id);});
}
async function sendPostViewerComment(postId){
  const input=$('#post-viewer-comment-form')?.querySelector('textarea');
  const body=String(input?.value||'').trim();
  if(body.length<2)return toast('Comentário curto demais.');
  const {data:replyRow,error}=await supabase.from('responses').insert({post_id:postId,author_id:state.profile.id,body}).select('id').single();
  if(error)return toast(state.suspended?'Sua conta está suspensa para novas interações.':'O comentário caiu no vazio.');
  dispatchPush('post_reply',replyRow?.id);
  if(isFeedTab())loadFeed();
  await openFeedImageViewer(postId);
}
async function toggleViewerPostReaction(postId,reaction){
  const {data:existing}=await supabase.from('post_reactions').select('reaction').eq('post_id',postId).eq('user_id',state.profile.id).maybeSingle();
  let result;
  if(existing?.reaction===reaction)result=await supabase.from('post_reactions').delete().eq('post_id',postId).eq('user_id',state.profile.id);
  else result=await supabase.from('post_reactions').upsert({post_id:postId,user_id:state.profile.id,reaction,updated_at:new Date().toISOString()},{onConflict:'post_id,user_id'});
  if(result.error)return toast(state.suspended?'Sua conta está suspensa para novas interações.':'A reação caiu no vazio.');
  if(existing?.reaction!==reaction)dispatchPush('post_reaction',postId);
  if(isFeedTab())loadFeed();
  await openFeedImageViewer(postId);
}


function profileMediaCardHtml(row,editable=false){
  const label=row.media_kind==='youtube'?'▶ YOUTUBE':row.media_kind==='spotify'?'♫ SPOTIFY':row.media_kind==='video'?'▶ VÍDEO':'♫ ÁUDIO';
  const linked=['youtube','spotify'].includes(row.media_kind);
  return `<article class="profile-media-card" data-profile-media="${row.id}">
    <div class="profile-media-head"><span>${label}</span><small>${ago(row.created_at)}</small></div>
    ${feedMediaHtml(row.media_url,row.media_kind,{compact:true})}
    <p data-profile-media-caption="${row.id}">${escapeHtml(row.caption||'sem legenda. silêncio também é curadoria.')}</p>
    ${editable?`<div class="profile-media-owner-actions"><button data-profile-media-edit="${row.id}">editar</button><button class="profile-media-delete" data-profile-media-delete="${row.id}" data-profile-media-path="${escapeAttr(row.storage_path||'')}">apagar mídia</button></div><div class="profile-media-edit hidden" data-profile-media-edit-panel="${row.id}"><textarea maxlength="420">${escapeHtml(row.caption||'')}</textarea>${linked?`<input type="url" value="${escapeAttr(externalMediaShareUrl(row.media_url))}" data-profile-media-link-input="${row.id}" placeholder="novo link do YouTube ou Spotify">`:''}<div><button data-profile-media-save="${row.id}">salvar</button><button data-profile-media-cancel="${row.id}">cancelar</button></div></div>`:''}
  </article>`;
}
async function loadProfileMedia(userId,editable=false,selector=editable?'#profile-media-list':'#public-media-list'){
  const host=$(selector);if(!host||!userId)return;
  const {data,error}=await supabase.from('profile_media').select('id,user_id,media_url,storage_path,media_kind,caption,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(36);
  if(error){host.innerHTML='<p class="profile-media-empty">A discoteca caiu atrás do servidor.</p>';return;}
  host.innerHTML=(data||[]).map(row=>profileMediaCardHtml(row,editable)).join('')||'<p class="profile-media-empty">Nada tocando por aqui. Silêncio também é curadoria.</p>';
  host.querySelectorAll('[data-profile-media-delete]').forEach(b=>b.onclick=()=>deleteProfileMedia(b.dataset.profileMediaDelete,b.dataset.profileMediaPath));
  host.querySelectorAll('[data-profile-media-edit]').forEach(b=>b.onclick=()=>host.querySelector(`[data-profile-media-edit-panel="${b.dataset.profileMediaEdit}"]`)?.classList.remove('hidden'));
  host.querySelectorAll('[data-profile-media-cancel]').forEach(b=>b.onclick=()=>host.querySelector(`[data-profile-media-edit-panel="${b.dataset.profileMediaCancel}"]`)?.classList.add('hidden'));
  host.querySelectorAll('[data-profile-media-save]').forEach(b=>b.onclick=()=>saveProfileMediaEdit(b.dataset.profileMediaSave));
}
async function uploadProfileMedia(){
  const external=parseExternalMediaLink($('#profile-media-link')?.value||'');
  if(!external)return toast('Cole um link válido do YouTube ou Spotify.');
  const caption=String($('#profile-media-caption')?.value||'').trim().slice(0,420);
  const btn=$('#profile-media-upload');if(btn){btn.disabled=true;btn.textContent='publicando...';}
  const {error}=await supabase.from('profile_media').insert({
    user_id:state.profile.id,
    media_url:external.url,
    storage_path:null,
    media_kind:external.kind,
    caption
  });
  if(btn){btn.disabled=false;btn.textContent='publicar no Canto';}
  if(error)return toast('O link chegou, mas o Canto fingiu que não conhece.');
  $('#profile-media-link').value='';$('#profile-media-caption').value='';
  toast(external.kind==='youtube'?'YouTube incorporado ao seu Canto.':'Spotify incorporado ao seu Canto.');
  loadProfileMedia(state.profile.id,true,'#profile-media-list');
}
async function saveProfileMediaEdit(id){
  const panel=document.querySelector(`[data-profile-media-edit-panel="${CSS.escape(id)}"]`);
  if(!panel)return;
  const caption=String(panel.querySelector('textarea')?.value||'').trim().slice(0,420);
  const linkInput=panel.querySelector('[data-profile-media-link-input]');
  const patch={caption};
  if(linkInput){
    const parsed=parseExternalMediaLink(linkInput.value);
    if(!parsed)return toast('O novo link precisa ser do YouTube ou Spotify.');
    patch.media_url=parsed.url;patch.media_kind=parsed.kind;
  }
  const {error}=await supabase.from('profile_media').update(patch).eq('id',id).eq('user_id',state.profile.id);
  if(error)return toast('A edição não foi salva.');
  toast('Mídia editada. O passado digital aceitou revisão.');
  loadProfileMedia(state.profile.id,true,'#profile-media-list');
}
async function deleteProfileMedia(id,path){
  if(!id||!confirm('Apagar esta mídia do seu Canto?'))return;
  const {error}=await supabase.from('profile_media').delete().eq('id',id).eq('user_id',state.profile.id);
  if(error)return toast('A mídia se recusou a sair do palco.');
  if(path)await supabase.storage.from('avesso-media').remove([path]);
  loadProfileMedia(state.profile.id,true,'#profile-media-list');
}


async function loadProfilePosts(profileId,selector='#profile-posts-list'){
  const host=$(selector);
  if(!host||!profileId)return;
  host.setAttribute('aria-busy','true');
  const {data:posts,error,count}=await supabase.from('posts')
    .select('id,author_id,recipient_id,body,image_url,media_url,media_kind,visibility,created_at,reshare_post_id,reshare_photo_id',{count:'exact'})
    .eq('author_id',profileId)
    .eq('visibility','publico')
    .order('created_at',{ascending:false})
    .limit(12);

  if(error){
    console.error('profile posts',error);
    host.removeAttribute('aria-busy');
    host.innerHTML='<p class="profile-posts-empty">As publicações públicas não quiseram sair do arquivo agora.</p>';
    return;
  }

  const rows=posts||[];
  if(!rows.length){
    host.removeAttribute('aria-busy');
    host.innerHTML='<p class="profile-posts-empty">Nenhuma publicação pública aqui ainda. O silêncio também ocupa espaço.</p>';
    updateProfilePostCounter(selector,0);
    return;
  }

  const ids=rows.map(row=>row.id);
  const recipientIds=[...new Set(rows.map(row=>row.recipient_id).filter(Boolean))];
  const [recipients,reactionRes,responseRes]=await Promise.all([
    liteProfilesByIds(recipientIds),
    supabase.from('post_reactions').select('post_id').in('post_id',ids),
    supabase.from('responses').select('post_id').in('post_id',ids)
  ]);

  const reactionCounts={};
  for(const row of reactionRes.data||[])reactionCounts[row.post_id]=(reactionCounts[row.post_id]||0)+1;
  const responseCounts={};
  for(const row of responseRes.data||[])responseCounts[row.post_id]=(responseCounts[row.post_id]||0)+1;

  host.innerHTML=rows.map((post,index)=>{
    const recipient=post.recipient_id?recipients[post.recipient_id]:null;
    const route=recipient
      ? `→ <button type="button" class="profile-post-recipient" data-profile-id="${post.recipient_id}">@${escapeHtml(recipient?.handle||'alguém')}</button>`
      : '→ comunidade';
    const reactionCount=reactionCounts[post.id]||0;
    const responseCount=responseCounts[post.id]||0;
    const image=post.image_url?postImageSrc(post.image_url):'';
    const turned=Boolean(post.reshare_post_id||post.reshare_photo_id);
    return `<article class="profile-post-card" data-profile-post="${post.id}">
      <header>
        <div>
          <span>${turned?'↻ VIRADO':'PUBLICAÇÃO'} // ${ago(post.created_at)}</span>
          <small>${route}</small>
        </div>
        <button type="button" class="profile-post-open" data-profile-open-post="${post.id}" aria-label="Abrir publicação completa">↗ abrir</button>
      </header>
      ${post.body?`<p class="profile-post-body">${renderEmoticonText(post.body)}</p>`:''}
      ${image?`<figure class="profile-post-image"><img src="${escapeAttr(image)}" alt="Imagem da publicação" loading="${index<3?'eager':'lazy'}" decoding="async"></figure>`:''}
      ${feedMediaHtml(post.media_url,post.media_kind)}
      <footer>
        <span>♥ ${reactionCount}</span>
        <span>↩ ${responseCount}</span>
        <span>${turned?'conteúdo virado':'público'}</span>
      </footer>
    </article>`;
  }).join('');

  host.removeAttribute('aria-busy');
  updateProfilePostCounter(selector,Number.isFinite(count)?count:rows.length);
  host.querySelectorAll('[data-profile-open-post]').forEach(button=>{
    button.onclick=()=>openFeedPostFromNotification(button.dataset.profileOpenPost);
  });
}
function updateProfilePostCounter(selector,count){
  const publicView=String(selector||'').includes('public');
  const navId=publicView?'public-posts':'posts';
  document.querySelectorAll(`[data-profile-jump="${navId}"] [data-profile-jump-count]`).forEach(el=>{
    el.textContent=String(count);
  });
}

async function loadInventory(){
  const host=$('#inventory-panel');
  if(!host||!state.profile?.id)return;
  host.innerHTML='<p class="inventory-loading">abrindo o armário...</p>';
  const [inventoryRes,catalogRes]=await Promise.all([
    supabase.from('avesso_user_inventory').select('user_id,item_id,quantity,acquisition_source,acquired_at').eq('user_id',state.profile.id),
    supabase.from('avesso_item_catalog').select('id,slug,item_type,name,description,asset_path,rarity,tradable,soulbound,metadata,sort_order,active').eq('active',true).order('sort_order',{ascending:true})
  ]);
  const catalog=Object.fromEntries((catalogRes.data||[]).map(x=>[x.id,x]));
  state.inventoryCatalog=catalog;
  state.userInventory=inventoryRes.data||[];
  if(inventoryRes.error||catalogRes.error){
    host.innerHTML='<p class="inventory-empty">O armário não abriu. A burocracia venceu por enquanto.</p>';
    return;
  }
  const items=state.userInventory.map(row=>({...row,item:catalog[row.item_id]})).filter(x=>x.item&&x.item.active!==false);
  if(!items.length){
    host.innerHTML='<div class="inventory-empty"><strong>INVENTÁRIO VAZIO</strong><span>Você ainda não tem itens equipáveis.</span></div>';
    const countNode=document.querySelector('[data-inventory-count]');if(countNode)countNode.textContent='0';
    return;
  }
  host.innerHTML='<div class="inventory-grid">'+items.map(entry=>{
    const item=entry.item;
    const action='<span class="inventory-soon">item catalogado</span>';
    const stateLabel='CATALOGADO';
    const art=item.asset_path
      ? '<img src="'+escapeAttr(item.asset_path)+'" alt="'+escapeAttr(item.name||'Item AVESSO')+'" loading="lazy" decoding="async">'
      : '<span aria-hidden="true">'+escapeHtml(item.metadata?.glyph||'✦')+'</span>';
    return '<article class="inventory-card rarity-'+escapeAttr(item.rarity||'common')+'"><div class="inventory-art">'+art+'</div><div class="inventory-copy"><span class="inventory-type">'+escapeHtml(item.item_type)+' · '+escapeHtml(item.rarity||'common')+'</span><h3>'+escapeHtml(item.name)+'</h3><p>'+escapeHtml(item.description||'')+'</p><small>'+(entry.quantity>1?'quantidade '+entry.quantity+' · ':'')+(item.soulbound?'não negociável':'negociável')+'</small></div><div class="inventory-action"><span class="inventory-state">'+stateLabel+'</span>'+action+'</div></article>';
  }).join('')+'</div>';
  const countNode=document.querySelector('[data-inventory-count]');if(countNode)countNode.textContent=String(items.length);
}
function economyErrorMessage(error){
  const code=String(error?.message||error?.code||'');
  const map={
    economy_not_live:'O Mercado está em SHADOW. Compra por SALDO ainda está bloqueada.',
    item_not_tradable:'Este item é soulbound ou ainda não foi liberado para negociação.',
    insufficient_inventory:'Você não tem essa quantidade disponível.',
    insufficient_saldo:'Saldo insuficiente.',
    listing_not_available:'Este anúncio não está mais disponível.',
    active_listing_exists:'Você já tem um anúncio ativo desse item.',
    cannot_buy_own_listing:'Você não pode comprar o próprio anúncio.',
    counterparty_inventory_changed:'A outra pessoa já não possui o item solicitado nessa quantidade.',
    offer_not_found:'Essa proposta não está mais disponível para você.',
    invalid_counterparty:'Escolha outra pessoa para a troca.',
    counterparty_not_found:'Não encontrei esse @ no AVESSO.'
  };
  return map[code]||map[code.replace(/^.*?:\s*/,'')]||'A operação não foi concluída. O banco recusou a negociação com motivo técnico.';
}

async function expireMarketListingIfNeeded(listing){
  if(!listing?.expires_at||new Date(listing.expires_at)>new Date())return false;
  const {data,error}=await supabase.rpc('avesso_market_expire_listing',{p_listing_id:listing.id});
  return !error&&data===true;
}

async function expireTradeOfferIfNeeded(offer){
  if(!offer?.expires_at||new Date(offer.expires_at)>new Date())return false;
  const {data,error}=await supabase.rpc('avesso_trade_expire_offer',{p_offer_id:offer.id});
  return !error&&data===true;
}

async function renderMarketPage(){
  if(state.tab!=='market'||!state.profile?.id)return;
  const host=$('#feed-list');
  if(!host)return;
  $('#feed-status')?.classList.add('hidden');
  host.innerHTML='<section class="market-shell"><div class="market-loading">abrindo o pregão. sem leiloeiro de NFT, prometo.</div></section>';

  const uid=state.profile.id;
  const [settingsRes,listingsRes,catalogRes,inventoryRes,offersRes]=await Promise.all([
    supabase.from('avesso_economy_settings').select('mode').eq('id','global').maybeSingle(),
    supabase.from('avesso_market_listings').select('id,seller_id,item_id,quantity,price_saldo,status,buyer_id,expires_at,created_at,updated_at').or('status.eq.active,seller_id.eq.'+uid+',buyer_id.eq.'+uid).order('created_at',{ascending:false}).limit(80),
    supabase.from('avesso_item_catalog').select('id,slug,item_type,name,description,asset_path,rarity,tradable,soulbound,active,sort_order').eq('active',true).order('sort_order',{ascending:true}),
    supabase.from('avesso_user_inventory').select('user_id,item_id,quantity').eq('user_id',uid),
    supabase.from('avesso_trade_offers').select('id,proposer_id,counterparty_id,status,note,expires_at,accepted_at,created_at,updated_at').or('proposer_id.eq.'+uid+',counterparty_id.eq.'+uid).order('created_at',{ascending:false}).limit(60)
  ]);

  const mode=settingsRes.data?.mode||'shadow';
  let listings=listingsRes.data||[];
  let offers=offersRes.data||[];
  const catalog=Object.fromEntries((catalogRes.data||[]).map(x=>[x.id,x]));
  const inventory=inventoryRes.data||[];
  const expiredListings=listings.filter(x=>x.status==='active'&&x.expires_at&&new Date(x.expires_at)<=new Date());
  const expiredOffers=offers.filter(x=>x.status==='pending'&&x.expires_at&&new Date(x.expires_at)<=new Date());
  if(expiredListings.length||expiredOffers.length){
    await Promise.allSettled([
      ...expiredListings.map(expireMarketListingIfNeeded),
      ...expiredOffers.map(expireTradeOfferIfNeeded)
    ]);
    listings=listings.filter(x=>!expiredListings.some(y=>y.id===x.id));
    offers=offers.filter(x=>!expiredOffers.some(y=>y.id===x.id));
  }

  const offerIds=offers.map(x=>x.id);
  const [linesRes,marketProfilesRes,tradeProfilesRes]=await Promise.all([
    offerIds.length
      ? supabase.from('avesso_trade_lines').select('offer_id,side,item_id,quantity').in('offer_id',offerIds)
      : Promise.resolve({data:[],error:null}),
    (()=>{const ids=[...new Set(listings.map(x=>x.seller_id))];return ids.length?supabase.from('profiles').select('id,handle,display_name').in('id',ids):Promise.resolve({data:[],error:null});})(),
    (()=>{const ids=[...new Set(offers.map(x=>x.proposer_id===uid?x.counterparty_id:x.proposer_id))];return ids.length?supabase.from('profiles').select('id,handle,display_name').in('id',ids):Promise.resolve({data:[],error:null});})()
  ]);
  const marketProfiles=Object.fromEntries((marketProfilesRes.data||[]).map(x=>[x.id,x]));
  const tradeProfiles=Object.fromEntries((tradeProfilesRes.data||[]).map(x=>[x.id,x]));
  const linesByOffer={};
  for(const row of linesRes.data||[])(linesByOffer[row.offer_id]??=[]).push(row);
  const tradableInventory=inventory.map(row=>({...row,item:catalog[row.item_id]})).filter(x=>x.item?.tradable&&!x.item?.soulbound);
  const tradableCatalog=Object.values(catalog).filter(x=>x.tradable&&!x.soulbound);
  const activeListings=listings.filter(x=>x.status==='active');
  const ownListings=listings.filter(x=>x.seller_id===uid&&x.status==='active');

  const artForItem=item=>item?.asset_path
    ? '<img src="'+escapeAttr(item.asset_path)+'" alt="'+escapeAttr(item.name||'Item AVESSO')+'" loading="lazy" decoding="async">'
    : '<span class="market-art-fallback" aria-hidden="true">◇</span>';

  const listingCards=activeListings.length
    ? activeListings.map(listing=>{
      const item=catalog[listing.item_id]||{};
      const seller=marketProfiles[listing.seller_id]||{};
      const own=listing.seller_id===uid;
      return '<article class="market-card '+(own?'is-own':'')+'"><div class="market-art">'+artForItem(item)+'</div><div class="market-card-copy"><span class="market-code">'+escapeHtml(item.rarity||'common')+' · '+(own?'SEU ANÚNCIO':'OFERTA')+'</span><h3>'+escapeHtml(item.name||'item desconhecido')+'</h3><p>'+escapeHtml(item.description||'Item catalogado no AVESSO.')+'</p><small>@'+escapeHtml(seller.handle||'desconhecido')+' · quantidade '+listing.quantity+'</small></div><div class="market-card-side"><strong>'+Number(listing.price_saldo).toLocaleString('pt-BR')+' SALDO</strong><span>'+(listing.expires_at?'expira '+new Date(listing.expires_at).toLocaleDateString('pt-BR'):'sem expiração')+'</span>'+(own?'<button type="button" data-market-cancel="'+listing.id+'">cancelar anúncio</button>':mode==='live'?'<button type="button" class="btn btn-acid" data-market-buy="'+listing.id+'">comprar</button>':'<button type="button" disabled>SHADOW // compra bloqueada</button>')+'</div></article>';
    }).join('')
    : '<div class="market-empty"><strong>NENHUM ANÚNCIO ATIVO</strong><span>Não há itens negociáveis circulando agora.</span></div>';

  const tradeCards=offers.length
    ? offers.map(offer=>{
      const incoming=offer.counterparty_id===uid;
      const otherId=incoming?offer.proposer_id:offer.counterparty_id;
      const other=tradeProfiles[otherId]||{};
      const lines=linesByOffer[offer.id]||[];
      const offerLines=lines.filter(x=>x.side==='offer');
      const requestLines=lines.filter(x=>x.side==='request');
      const sideHtml=(rows)=>rows.length?rows.map(row=>{const item=catalog[row.item_id]||{};return '<span class="trade-item-line">'+row.quantity+'× '+escapeHtml(item.name||'item')+'</span>';}).join(''):'<span class="trade-item-line">nenhum</span>';
      let actions='';
      if(offer.status==='pending'){
        if(incoming)actions='<button type="button" class="btn btn-acid" data-trade-accept="'+offer.id+'">aceitar</button><button type="button" data-trade-reject="'+offer.id+'">recusar</button>';
        else actions='<button type="button" data-trade-cancel="'+offer.id+'">cancelar</button>';
      }
      return '<article class="trade-card '+(incoming?'is-incoming':'is-outgoing')+'"><header><div><span class="market-code">'+(incoming?'TROCA RECEBIDA':'TROCA ENVIADA')+'</span><h3>@'+escapeHtml(other.handle||'desconhecido')+'</h3></div><span class="trade-status">'+escapeHtml(offer.status)+'</span></header><div class="trade-lanes"><div><small>VOCÊ ENTREGA</small>'+sideHtml(incoming?requestLines:offerLines)+'</div><div class="trade-arrow">⇄</div><div><small>VOCÊ RECEBE</small>'+sideHtml(incoming?offerLines:requestLines)+'</div></div>'+(offer.note?'<p class="trade-note">'+escapeHtml(offer.note)+'</p>':'')+'<footer><small>'+new Date(offer.created_at).toLocaleString('pt-BR')+(offer.expires_at?' · até '+new Date(offer.expires_at).toLocaleDateString('pt-BR'):'')+'</small><div class="trade-actions">'+actions+'</div></footer></article>';
    }).join('')
    : '<div class="market-empty"><strong>NENHUMA TROCA PENDENTE</strong><span>Propostas bilaterais aparecerão aqui. Nada de leilão misterioso nem item sumindo no vazio.</span></div>';

  const marketCreateOptions=tradableInventory.length
    ? tradableInventory.map(x=>'<option value="'+x.item_id+'">'+escapeHtml(x.item.name)+' · '+x.quantity+' disponível</option>').join('')
    : '<option value="">nenhum item negociável no seu inventário</option>';
  const tradeGiveOptions=tradableInventory.length
    ? tradableInventory.map(x=>'<option value="'+x.item_id+'">'+escapeHtml(x.item.name)+' · até '+x.quantity+'</option>').join('')
    : '<option value="">nenhum item negociável</option>';
  const tradeReceiveOptions=tradableCatalog.length
    ? tradableCatalog.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join('')
    : '<option value="">nenhum item negociável no catálogo</option>';

  host.innerHTML='<section class="market-shell">'+
    '<header class="market-hero"><div><span class="section-code">ECONOMIA // MERCADO & TROCAS</span><h2>O que é seu pode circular. <em>Sem cassino.</em></h2><p>Mercado usa SALDO somente quando a economia estiver live. Trocas diretas funcionam separadas disso, com escrow e validação no banco.</p></div><div class="market-mode '+(mode==='live'?'is-live':'is-shadow')+'"><b>'+escapeHtml(String(mode).toUpperCase())+'</b><span>'+ (mode==='live'?'mercado operacional':'economia em shadow mode')+'</span></div></header>'+
    '<section class="market-warning"><strong>REGRA DO AVESSO</strong><span>'+ (mode==='live'?'Compras e vendas estão liberadas para itens explicitamente negociáveis.':'Nenhum saldo será gasto ou criado nesta etapa. O botão de compra fica bloqueado até a economia sair de SHADOW.')+'</span></section>'+
    '<div class="market-layout">'+
      '<section class="market-panel"><div class="market-panel-head"><div><span class="section-code">FEIRA // ANÚNCIOS</span><h3>Itens à venda</h3></div><button type="button" data-market-refresh>↻ atualizar</button></div><div class="market-listings">'+listingCards+'</div></section>'+
      '<aside class="market-side-panel"><span class="section-code">PUBLICAR // ANÚNCIO</span><h3>Colocar um item na feira</h3><p>O item sai do seu inventário e fica em escrow até vender, cancelar ou expirar.</p><form id="market-listing-form"><label>item<select name="item_id" '+(mode!=='live'||!tradableInventory.length?'disabled':'')+'>'+marketCreateOptions+'</select></label><label>quantidade<input name="quantity" type="number" min="1" step="1" value="1" '+(mode!=='live'||!tradableInventory.length?'disabled':'')+'></label><label>preço em SALDO<input name="price_saldo" type="number" min="1" max="2147483647" step="1" placeholder="ex.: 25" '+(mode!=='live'||!tradableInventory.length?'disabled':'')+'></label><label>expiração<select name="expiry" '+(mode!=='live'||!tradableInventory.length?'disabled':'')+'><option value="7">7 dias</option><option value="1">24 horas</option><option value="0">sem expiração</option></select></label><button type="submit" class="btn btn-acid" '+(mode!=='live'||!tradableInventory.length?'disabled':'')+'>publicar anúncio</button></form><small class="market-form-note">'+(mode==='live'?(tradableInventory.length?'Seu item será reservado no escrow.':'Você não tem itens negociáveis agora.'):'BLOQUEADO // SHADOW não movimenta SALDO.')+'</small></aside>'+
    '</div>'+
    '<section class="market-panel trade-panel"><div class="market-panel-head"><div><span class="section-code">TROCAS // BILATERAL</span><h3>Troque diretamente com alguém</h3></div></div><div class="trade-create-grid"><form id="trade-create-form" class="trade-create-form"><label>@ da pessoa<input name="handle" maxlength="24" autocomplete="off" placeholder="usuario_avesso" '+(!tradableInventory.length||!tradableCatalog.length?'disabled':'')+'></label><label>você entrega<select name="offer_item" '+(!tradableInventory.length?'disabled':'')+'>'+tradeGiveOptions+'</select></label><label>você recebe<select name="request_item" '+(!tradableCatalog.length?'disabled':'')+'>'+tradeReceiveOptions+'</select></label><label>quantidade<input name="quantity" type="number" min="1" step="1" value="1" '+(!tradableInventory.length?'disabled':'')+'></label><label>validade<select name="expiry" '+(!tradableInventory.length?'disabled':'')+'><option value="7">7 dias</option><option value="1">24 horas</option><option value="0">sem expiração</option></select></label><label>nota<input name="note" maxlength="280" placeholder="contexto opcional" '+(!tradableInventory.length?'disabled':'')+'></label><button type="submit" class="btn btn-acid" '+(!tradableInventory.length||!tradableCatalog.length?'disabled':'')+'>enviar proposta</button></form><div class="trade-rule-card"><span>ESCROW // ATIVO</span><strong>Os itens oferecidos ficam reservados.</strong><p>Aceite, recuse, cancele ou deixe expirar. O servidor devolve ou transfere tudo de forma atômica.</p><small>'+ (tradableInventory.length?'há itens negociáveis no seu inventário':'nenhum item negociável no seu inventário ainda')+'</small></div></div><div class="trade-list">'+tradeCards+'</div></section>'+
    '<section class="market-panel market-footnote"><span class="section-code">AUDITORIA // TRANSAÇÕES</span><p>Cada criação, cancelamento, expiração, compra e troca gera um evento interno de auditoria. O log não fica exposto ao navegador.</p></section>'+
  '</section>';

  host.querySelector('[data-market-refresh]')?.addEventListener('click',()=>renderMarketPage());
  host.querySelectorAll('[data-market-buy]').forEach(btn=>btn.onclick=async()=>{
    btn.disabled=true;
    const {data,error}=await supabase.rpc('avesso_market_buy',{p_listing_id:btn.dataset.marketBuy});
    if(error)toast(economyErrorMessage(error));
    else toast(data===false?'Anúncio expirado e item devolvido.':'Compra concluída.');
    await renderMarketPage();
  });
  host.querySelectorAll('[data-market-cancel]').forEach(btn=>btn.onclick=async()=>{
    btn.disabled=true;
    const {error}=await supabase.rpc('avesso_market_cancel_listing',{p_listing_id:btn.dataset.marketCancel});
    if(error)toast(economyErrorMessage(error));else toast('Anúncio cancelado. Item devolvido ao inventário.');
    await renderMarketPage();
  });
  host.querySelector('#market-listing-form')?.addEventListener('submit',async e=>{
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const itemId=String(f.get('item_id')||'');
    const qty=Math.max(1,Number.parseInt(String(f.get('quantity')||'1'),10));
    const price=Math.max(1,Number.parseInt(String(f.get('price_saldo')||'0'),10));
    const days=Number.parseInt(String(f.get('expiry')||'7'),10);
    const expiresAt=days>0?new Date(Date.now()+days*86400000).toISOString():null;
    const button=e.currentTarget.querySelector('button[type="submit"]');if(button)button.disabled=true;
    const {data,error}=await supabase.rpc('avesso_market_create_listing',{p_item_id:itemId,p_quantity:qty,p_price_saldo:price,p_expires_at:expiresAt});
    if(error)toast(economyErrorMessage(error));else toast('Anúncio publicado.');
    if(button)button.disabled=false;
    await renderMarketPage();
    if(data)trackAction('market_listing_created','market',{listing_id:data});
  });
  host.querySelector('#trade-create-form')?.addEventListener('submit',async e=>{
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const handle=String(f.get('handle')||'').trim().replace(/^@/,'').toLowerCase();
    const offerItem=String(f.get('offer_item')||'');
    const requestItem=String(f.get('request_item')||'');
    const qty=Math.max(1,Number.parseInt(String(f.get('quantity')||'1'),10));
    const note=String(f.get('note')||'').trim().slice(0,280);
    const days=Number.parseInt(String(f.get('expiry')||'7'),10);
    if(!handle||!offerItem||!requestItem)return toast('Preencha pessoa e os dois lados da troca.');
    if(offerItem===requestItem)return toast('Trocar o mesmo item por ele mesmo é um nível de burocracia que nem o AVESSO merece.');
    const {data:person,error:personError}=await supabase.from('profiles').select('id,handle,display_name').eq('handle',handle).maybeSingle();
    if(personError||!person)return toast('Não encontrei esse @ no AVESSO.');
    if(person.id===uid)return toast('Você não pode abrir uma troca consigo mesmo.');
    const expiresAt=days>0?new Date(Date.now()+days*86400000).toISOString():null;
    const button=e.currentTarget.querySelector('button[type="submit"]');if(button)button.disabled=true;
    const {data,error}=await supabase.rpc('avesso_trade_create_offer',{p_counterparty_id:person.id,p_offer:[{item_id:offerItem,quantity:qty}],p_request:[{item_id:requestItem,quantity:qty}],p_note:note,p_expires_at:expiresAt});
    if(error)toast(economyErrorMessage(error));else toast('Proposta enviada para @'+person.handle+'.');
    if(button)button.disabled=false;
    await renderMarketPage();
    if(data)trackAction('trade_offer_created','market',{offer_id:data});
  });
  host.querySelectorAll('[data-trade-accept]').forEach(btn=>btn.onclick=async()=>{
    btn.disabled=true;
    const {data,error}=await supabase.rpc('avesso_trade_accept_offer',{p_offer_id:btn.dataset.tradeAccept});
    if(error)toast(economyErrorMessage(error));else toast(data===false?'A proposta expirou e os itens voltaram ao dono.':'Troca concluída.');
    await renderMarketPage();
  });
  host.querySelectorAll('[data-trade-reject]').forEach(btn=>btn.onclick=async()=>{
    btn.disabled=true;
    const {error}=await supabase.rpc('avesso_trade_reject_offer',{p_offer_id:btn.dataset.tradeReject});
    if(error)toast(economyErrorMessage(error));else toast('Proposta recusada. Itens devolvidos.');
    await renderMarketPage();
  });
  host.querySelectorAll('[data-trade-cancel]').forEach(btn=>btn.onclick=async()=>{
    btn.disabled=true;
    const {error}=await supabase.rpc('avesso_trade_cancel_offer',{p_offer_id:btn.dataset.tradeCancel});
    if(error)toast(economyErrorMessage(error));else toast('Proposta cancelada. Itens devolvidos.');
    await renderMarketPage();
  });
}

async function renderProfile(){
  $('#feed-status').classList.add('hidden');
  const mode=state.world.preferences?.participation_mode||'world';
  const interferenceOnline=Boolean(state.world.settings?.world_interventions_enabled);
  $('#feed-list').innerHTML=`<section class="profile-control" style="--profile-wallpaper:url('${wallpaperUrl(state.profile.profile_wallpaper)}')">
    <header class="profile-control-hero">
      <div class="profile-avatar-large">${avatarHtml(state.profile.avatar_url,state.profile.display_name)}</div>
      <div class="profile-hero-identity"><span class="section-code">MEU CANTO // IDENTIDADE</span><div class="profile-name-listening-row"><h2>${identityNameHtml(state.profile.id,state.profile.display_name,'profile-owner-name')}</h2><div id="profile-hero-listening" class="profile-hero-listening profile-hero-listening-inline">${nowPlayingHtml(state.profile)||'<div class="now-playing-empty compact">aguardando o player...</div>'}</div></div><p>@${escapeHtml(state.profile.handle)}</p><div id="profile-hero-corner-music">${cornerMusicBadgeHtml(state.profile,{owner:true})}</div><button id="open-avatar-picker">mudar foto de perfil</button></div>
    </header>
    <section class="inventory-control" id="profile-inventory">
      <div class="inventory-heading">
        <div>
          <span class="section-code">INVENTÁRIO // PRIMEIRO PLANO</span>
          <h2>O que é seu fica visível.</h2>
          <p>Itens do catálogo que você possui. O inventário mostra o que é seu.</p>
        </div>
        <div class="inventory-heading-meta" aria-label="Resumo do inventário">
          <span class="inventory-stat"><b data-inventory-count>0</b> itens no canto</span>
          <span class="inventory-stat"><b>SHADOW</b> saldo em preparação</span>
        </div>
      </div>
      <div id="inventory-panel" class="inventory-grid" aria-live="polite"><p class="inventory-loading">abrindo o armário...</p></div>
    </section>
    <section class="profile-story-section">
      <div><span class="section-code">STORIES // SEU CANTO</span><h2>24 horas de contexto questionável</h2><p>Publique daqui também. Amigos e outros usuários podem reagir e comentar conforme a visibilidade escolhida.</p></div>
      <button id="profile-story-create">＋ postar story</button>
      <div id="profile-story-list" class="profile-story-list"><p class="story-empty">procurando coisas que ainda não expiraram...</p></div>
    </section>
    <section class="profile-posts-control">
      <div class="profile-posts-heading"><div><span class="section-code">PUBLICAÇÕES // SUA VOZ NO AVESSO</span><h2>Do feed para o seu Canto</h2><p>As últimas publicações públicas também moram aqui. O perfil finalmente lembra que você fala, não só configura coisas.</p></div><button type="button" class="profile-posts-feed-link" data-profile-go-feed>↗ abrir feed</button></div>
      <div id="profile-posts-list" class="profile-posts-list"><p class="profile-posts-empty">procurando o que você publicou sem esconder atrás de configurações...</p></div>
    </section>
    <div class="profile-settings-grid">
      <section class="profile-settings-card"><span class="section-code">PERFIL</span><label>Nome exibido <small>livre como nickname de MSN; símbolos e emojis são bem-vindos</small><input id="profile-display-name" maxlength="80" value="${escapeAttr(state.profile.display_name)}"></label><label>Status ao lado do nome <small>aparece de forma compacta nas conversas</small><input id="profile-status" maxlength="140" value="${escapeAttr(state.profile.status_message||'')}" placeholder="online, mas discutivelmente disponível"></label><label>Aparecer como<select id="profile-presence"><option value="online">● online</option><option value="away">◐ ausente</option><option value="invisible">○ invisível</option></select></label><label>Bio<textarea id="profile-bio" maxlength="300">${escapeHtml(state.profile.bio||'')}</textarea></label><button id="save-profile-settings">salvar alterações</button></section>
      <section class="profile-settings-card listening-privacy-card"><span class="section-code">PRIVACIDADE // OUVINDO AGORA</span><h3>Seu player não precisa virar testemunha</h3><label class="listening-privacy-switch"><input id="listening-visible" type="checkbox" ${state.profile.listening_visible?'checked':''}><span><b>mostrar o que estou ouvindo</b><small>ativa o status musical no seu Canto</small></span></label><label class="listening-privacy-switch"><input id="chat-listening-visible" type="checkbox" ${state.profile.chat_listening_visible!==false?'checked':''}><span><b>mostrar também nas conversas</b><small>fica ao lado do seu nome, sem ocupar a coluna do avatar</small></span></label><div id="profile-now-playing-preview" class="profile-now-playing-preview">${nowPlayingHtml(state.profile)||'<div class="now-playing-empty">nada detectado agora. o silêncio também tem presença.</div>'}</div><div class="manual-now-playing"><span>FALLBACK MANUAL // SÓ SE A PONTE NÃO ESTIVER DISPONÍVEL</span><input id="manual-now-playing-url" type="url" inputmode="url" autocomplete="off" placeholder="YouTube ou Spotify"><div><button id="save-manual-now-playing" type="button">usar este link</button><button id="stop-now-playing" type="button">parar de ouvir</button></div></div><button id="save-listening-privacy" type="button">salvar privacidade</button><small id="listening-bridge-status">${state.presenceBridgeSeen?'PONTE ATIVA // recebendo do navegador':'PONTE AUSENTE // use o link manual ou o AVESSO Presence'}</small><em>A detecção automática de outras abas exige o AVESSO Presence. Sem ele, o link manual funciona no desktop e no celular. Navegadores comuns não deixam um site bisbilhotar o resto do aparelho. Uma rara decisão sensata.</em></section>
      <section class="profile-settings-card security-card"><span class="section-code">CONTA // SEGURANÇA</span><p><b>E-mail</b><br>${escapeHtml(state.session?.user?.email||'')}</p><label>Nova senha<input id="profile-password" type="password" minlength="8" autocomplete="new-password"></label><label>Confirmar nova senha<input id="profile-password-confirm" type="password" minlength="8" autocomplete="new-password"></label><button id="change-password">alterar senha</button><small>Seu @ continua estável para links. Seu nome exibido pode trocar de personalidade quantas vezes quiser.</small></section><section class="profile-settings-card onboarding-help-card"><span class="section-code">AJUDA // PRIMEIRA ENTRADA</span><h3>Rever como o AVESSO funciona</h3><p>Avatar, mapa da rede, personagens, notificações e áreas principais. Suas configurações atuais não são apagadas.</p><button id="reopen-onboarding" type="button">rever introdução</button><small>A introdução parte das escolhas que você já usa hoje.</small></section>
    </div>
    <section class="wallpaper-control"><span class="section-code">AMBIENTE // 10 REALIDADES DISPONÍVEIS</span><h2>Seu Canto não precisa parecer aluguel mobiliado</h2><p>Escolha um cenário para o perfil e outro para o AVESSO inteiro. Porque até o caos merece papel de parede.</p><div class="wallpaper-current-grid"><button id="choose-profile-wallpaper" style="--thumb:url('${wallpaperUrl(state.profile.profile_wallpaper)}')"><span>MEU CANTO</span><b>${escapeHtml(WALLPAPER_OPTIONS.find(x=>x[0]===state.profile.profile_wallpaper)?.[1]||'Cidade 56K')}</b></button><button id="choose-app-wallpaper" style="--thumb:url('${wallpaperUrl(state.profile.app_wallpaper)}')"><span>AVESSO</span><b>${escapeHtml(WALLPAPER_OPTIONS.find(x=>x[0]===state.profile.app_wallpaper)?.[1]||'Cidade 56K')}</b></button></div></section>
    <section class="corner-music-control"><span class="section-code">TRILHA // ENTRADA DO CANTO</span><h2>Uma música entra antes da conversa</h2><p>O visitante não vê player nenhum. Cole YouTube ou Spotify e escolha se a trilha tenta tocar automaticamente quando alguém entra.</p><div class="corner-music-form"><label>LINK DA MÚSICA<input id="corner-music-url" type="url" inputmode="url" autocomplete="off" value="${escapeAttr(state.profile.corner_music_url||'')}" placeholder="YouTube ou Spotify"></label><label class="corner-music-switch"><input id="corner-music-enabled" type="checkbox" ${state.profile.corner_music_enabled?'checked':''}><span><b>tocar automaticamente</b><small>você pode desligar e ligar novamente sem perder o link</small></span></label><div class="corner-music-actions"><button id="save-corner-music">salvar trilha</button><button id="clear-corner-music" type="button">remover</button></div><small id="corner-music-status">${state.profile.corner_music_url?(state.profile.corner_music_enabled?'ATIVA // visitantes recebem a trilha ao entrar':'DESLIGADA // link guardado'):'SEM FITA // escolha um link quando quiser'}</small><em>Nota técnica: Firefox, Chrome e Brave podem bloquear áudio automático até a primeira interação do visitante. O AVESSO tenta de novo nesse primeiro clique, sem mostrar o player.</em></div></section>
    <section class="profile-album-control"><span class="section-code">ÁLBUM // FOTOS QUE VOCÊ DECIDIU NÃO APAGAR</span><h2>Seu álbum</h2><p>Poste imagens no seu Canto. Reações existem, mas continuam sem virar olimpíada social.</p><div class="album-upload-row"><input id="album-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><input id="album-caption" maxlength="180" placeholder="legenda opcional. autocontrole também."><button id="album-upload">adicionar foto</button></div><div id="profile-album" class="profile-album-grid"><p>carregando memórias...</p></div></section>
    <section class="profile-media-control"><span class="section-code">MÍDIA // SOM & MOVIMENTO</span><h2>Sua fita, seu clipe, seu problema</h2><p>Cole um link do YouTube ou Spotify. Sem upload de arquivo e sem autoplay, porque ainda resta alguma civilização.</p><div class="profile-media-upload link-only"><input id="profile-media-link" type="url" inputmode="url" placeholder="cole um link do YouTube ou Spotify"><input id="profile-media-caption" maxlength="420" placeholder="legenda opcional. contexto não machuca."><button id="profile-media-upload">publicar no Canto</button></div><div id="profile-media-list" class="profile-media-grid"><p>rebobinando...</p></div></section>
    <section class="guestbook-section guestbook-own"><span class="section-code">RECADOS // DEIXARAM ISSO AQUI</span><h2>Recados no seu Canto</h2><p>Amigos podem deixar texto, links, emojis e imagens — e você também pode deixar um recado na própria parede. Você continua com a sofisticada tecnologia chamada “apagar”.</p><div class="guestbook-composer"><textarea id="guestbook-body" maxlength="1200" placeholder="deixe um recado na sua própria parede..."></textarea><div><label class="guestbook-file">＋ imagem<input id="guestbook-image" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label><button id="guestbook-submit" type="button">deixar recado</button></div></div><div id="profile-guestbook" class="guestbook-list"><p>procurando bilhetes na porta...</p></div></section>
    <section class="friends-control"><span class="section-code">PESSOAS // AMIGOS</span><h2>Lista de pessoas que você aceitou voluntariamente</h2><div id="friends-panel"><p>carregando relações humanas...</p></div></section>
    <section class="blocked-control"><span class="section-code">CONTROLE // BLOQUEADOS</span><h2>Porta fechada também é interface</h2><p>Bloquear encerra amizade e impede novas mensagens. Desbloquear não cria amizade de volta, porque nem botão deveria ter esse poder.</p><div id="blocked-panel"><p>consultando bloqueios...</p></div></section>
  </section>
  <section class="world-preferences">
    <span class="section-code">MUNDO // NÍVEL DE INTERFERÊNCIA</span>
    <h2>Quanto o AVESSO pode entrar no seu Canto?</h2>
    <p>Você escolhe o nível de bagunça. Porque consentimento continua sendo uma tecnologia surpreendentemente útil.</p>
    <div class="world-mode-grid">
      <button class="world-mode-option ${mode==='observer'?'active':''}" data-world-mode="observer"><strong>OBSERVADOR ${mode==='observer'?'<i>ATIVO</i>':''}</strong><small>O mundo acontece. Personagens mantêm as mãos longe do seu perfil.</small></button>
      <button class="world-mode-option ${mode==='world'?'active':''}" data-world-mode="world"><strong>MUNDO ${mode==='world'?'<i>ATIVO</i>':''}</strong><small>Visitas, falas e acontecimentos. Sem vandalismo cosmético pessoal.</small></button>
      <button class="world-mode-option ${mode==='chaos'?'active':''}" data-world-mode="chaos"><strong>CAOS ${mode==='chaos'?'<i>ATIVO</i>':''}</strong><small>404 pode interagir pessoalmente. A sabotagem visual continua controlada pelo sistema global.</small></button>
    </div>
    <div class="ai-context-card ${state.profile.ai_browser_context_visible?'enabled':'disabled'}"><div class="ai-context-copy"><span class="ai-context-code">AQUELE QUE LÊ TUDO // CONTEXTO EXTERNO</span><b>Perceber troca de aba</b><small>Com AVESSO Presence, ele recebe apenas domínio, título visível da aba e se existe áudio. Não recebe texto digitado, mensagens, formulários nem conteúdo interno.</small><small id="ai-browser-context-status">${state.profile.ai_browser_context_visible?'ATIVO // contexto mínimo liberado':'DESLIGADO // só enxerga o que acontece dentro do AVESSO'}</small></div><label class="ai-context-switch" title="Permitir contexto mínimo de outras abas"><input id="ai-browser-context-visible" type="checkbox" ${state.profile.ai_browser_context_visible?'checked':''}><span aria-hidden="true"></span><em>${state.profile.ai_browser_context_visible?'ON':'OFF'}</em></label></div>
    <div class="world-pref-foot"><span id="profile-world-status">carregando modo...</span><small>${interferenceOnline?'Interferências visuais globais estão online.':'O motor visual ainda está bloqueado globalmente.'} Personagens nunca reescrevem o que você publicou.</small></div>
  </section>`;
  $('#open-avatar-picker').onclick=openAvatarDialog;
  loadInventory();
  $('#profile-story-create').onclick=openStoryCreate;
  $('#save-profile-settings').onclick=saveProfileSettings;
  $('#save-listening-privacy').onclick=saveListeningPrivacy;
  $('#save-manual-now-playing').onclick=saveManualNowPlaying;
  $('#stop-now-playing').onclick=stopNowPlayingStatus;
  const browserContextToggle=$('#ai-browser-context-visible');if(browserContextToggle)browserContextToggle.onchange=saveAIBrowserContextVisibility;
  $('#change-password').onclick=changePassword;
  $('#reopen-onboarding')?.addEventListener('click',()=>openOnboarding({force:true}));
  $('#profile-presence').value=state.profile.presence_mode||'online';
  $('#profile-presence').onchange=e=>setPresenceMode(e.target.value);
  $('#album-upload').onclick=uploadAlbumPhoto;
  $('#profile-media-upload').onclick=uploadProfileMedia;
  $('#save-corner-music').onclick=saveCornerMusicSettings;
  $('#clear-corner-music').onclick=clearCornerMusicSettings;
  $('#corner-music-url').oninput=e=>{
    const status=$('#corner-music-status');
    if(!e.target.value.trim())status.textContent='SEM FITA // escolha um link quando quiser';
    else status.textContent=parseExternalMediaLink(e.target.value)?'LINK RECONHECIDO // pronto para salvar':'LINK NÃO RECONHECIDO // use YouTube ou Spotify';
  };
  $('#choose-profile-wallpaper').onclick=()=>openWallpaperDialog('profile');
  $('#choose-app-wallpaper').onclick=()=>openWallpaperDialog('app');
  document.querySelectorAll('[data-world-mode]').forEach(b=>b.onclick=()=>saveWorldMode(b.dataset.worldMode));
  setWorldModeLabel();
  loadFriendPanel();
  loadBlockedPanel();
  loadProfileStories(state.profile.id,'#profile-story-list');
  loadProfilePosts(state.profile.id,'#profile-posts-list');
  $('[data-profile-go-feed]')?.addEventListener('click',()=>document.querySelector('[data-app-tab="feed"]')?.click());
  loadAlbum(state.profile.id,true);
  loadProfileMedia(state.profile.id,true,'#profile-media-list');
  $('#guestbook-submit')?.addEventListener('click',()=>sendGuestbookEntry(state.profile.id));
  loadGuestbook(state.profile.id,'#profile-guestbook');
  if(state.profile.corner_music_url&&!state.profile.corner_music_title){
    resolveMediaMetadata(state.profile.corner_music_url).then(async metadata=>{
      if(!metadata?.title||state.tab!=='profile')return;
      const patch={corner_music_title:metadata.title,corner_music_provider:metadata.provider||state.profile.corner_music_provider||null,updated_at:new Date().toISOString()};
      const {data}=await supabase.from('profiles').update(patch).eq('id',state.profile.id).select().single();
      if(data){
        state.profile=data;
        const hero=$('#profile-hero-corner-music');if(hero)hero.innerHTML=cornerMusicBadgeHtml(state.profile,{owner:true});
      }
    });
  }
  algoSay('profile');
  window.postMessage({type:'AVESSO_PRESENCE_REQUEST'},location.origin);
  setTimeout(()=>maybeWorldCharacter('profile',{surface:'profile'},.12,180000),900);
}
async function saveAvatar(url){
  if(!AVATAR_OPTIONS.some(x=>x[1]===url))return;
  const {data,error}=await supabase.from('profiles').update({avatar_url:url}).eq('id',state.profile.id).select().single();
  if(error)return toast('O avatar se recusou a cooperar. Dramático.');
  state.profile=data;renderNavAvatar();
  if($('#avatar-dialog').open)closeCompatDialog($('#avatar-dialog'));
  renderProfile();
  trackAction('avatar_changed','profile',{avatar:url});
  askWorldCharacter('avatar_changed',{action_type:'avatar_changed',surface:'profile',metadata:{avatar:url}});
  toast('Avatar atualizado. A crise de identidade agora está em 16 bits.');
}
async function requestFriend(userId){
  if(!userId||userId===state.profile.id)return;
  const {data:ownBlock}=await supabase.from('blocks').select('blocked_id').eq('blocker_id',state.profile.id).eq('blocked_id',userId).maybeSingle();
  if(ownBlock)return toast('Você bloqueou esta pessoa. Desbloqueie antes de mandar amizade. Contradição social evitada.');
  const {data:friendship,error}=await supabase.from('friendships').insert({requester_id:state.profile.id,addressee_id:userId,status:'pending'}).select('id').single();
  if(error){
    if(String(error.code)==='23505')return toast('Essa relação já existe em algum estado burocrático.');
    if(String(error.code)==='P0001')return toast('Pedidos demais em pouco tempo. A diplomacia digital entrou em intervalo.');
    return toast('Não foi possível enviar o pedido.');
  }
  dispatchPush('friend_request',friendship?.id);
  toast('Pedido de amizade enviado. Sem poke. Ainda.');
  openPublicProfile(userId);
}
async function getFriendshipWith(userId){
  const {data}=await supabase.from('friendships').select('*')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .limit(20);
  return (data||[]).find(r=>
    (r.requester_id===state.profile.id&&r.addressee_id===userId)||
    (r.addressee_id===state.profile.id&&r.requester_id===userId)
  )||null;
}
async function loadGuestbook(profileId,selector='#public-guestbook-list'){
  const host=$(selector);if(!host||!profileId)return;
  const {data:entries,error}=await supabase.from('guestbook_entries')
    .select('id,profile_id,author_id,body,image_path,created_at')
    .eq('profile_id',profileId)
    .order('created_at',{ascending:false})
    .limit(80);
  if(error){host.innerHTML='<p class="guestbook-empty">Os recados caíram atrás da estante.</p>';return;}
  const ids=[...new Set((entries||[]).map(x=>x.author_id))];
  let profiles={};
  if(ids.length){
    const {data}=await supabase.from('profiles').select('id,display_name,handle,avatar_url').in('id',ids);
    profiles=Object.fromEntries((data||[]).map(p=>[p.id,p]));
  }
  host.innerHTML=(entries||[]).map(entry=>{
    const author=profiles[entry.author_id]||{};
    const canDelete=entry.author_id===state.profile.id||entry.profile_id===state.profile.id;
    return `<article class="guestbook-card" data-recado-id="${entry.id}">
      <header>
        <button class="guestbook-avatar" data-profile-id="${entry.author_id}">${avatarHtml(author.avatar_url,author.display_name||'?')}</button>
        <div><button class="user-link" data-profile-id="${entry.author_id}">${identityNameHtml(entry.author_id,author.display_name||'alguém')}</button><small>@${escapeHtml(author.handle||'...')} · ${ago(entry.created_at)}</small></div>
        ${canDelete?`<button class="guestbook-delete" data-recado-delete="${entry.id}" data-recado-image="${escapeAttr(entry.image_path||'')}" title="Apagar recado">×</button>`:''}
      </header>
      ${entry.body?`<p>${richText(entry.body)}</p>`:''}
      ${entry.image_path?`<figure><img src="${escapeAttr(guestbookImageUrl(entry.image_path))}" alt="Imagem deixada no recado" loading="lazy"></figure>`:''}
    </article>`;
  }).join('')||'<p class="guestbook-empty">Nenhum recado ainda. A parede está limpa de um jeito suspeito.</p>';
  $$('[data-recado-delete]').forEach(b=>b.onclick=()=>deleteGuestbookEntry(b.dataset.recadoDelete,b.dataset.recadoImage,profileId,selector));
}
async function sendGuestbookEntry(profileId){
  if(!profileId)return;
  const ownWall=profileId===state.profile.id;
  const body=String($('#guestbook-body')?.value||'').trim().slice(0,1200);
  const file=$('#guestbook-image')?.files?.[0]||null;
  if(!body&&!file)return toast('Escreva alguma coisa ou escolha uma imagem. Telepatia segue fora do plano grátis.');
  if(file&&file.size>8*1024*1024)return toast('Imagem de até 8 MB. O mural não é um datacenter.');
  if(file&&!/^image\/(jpeg|png|webp|gif)$/i.test(file.type))return toast('No recado, imagem precisa ser JPG, PNG, WEBP ou GIF.');
  const btn=$('#guestbook-submit');if(btn){btn.disabled=true;btn.textContent='pregando na parede...';}
  let imagePath=null;
  if(file){
    imagePath=`${state.profile.id}/${profileId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const {error:uploadError}=await supabase.storage.from('avesso-recados').upload(imagePath,file,{cacheControl:'3600',upsert:false,contentType:file.type});
    if(uploadError){if(btn){btn.disabled=false;btn.textContent='deixar recado';}return toast('A imagem recusou a vida pública.');}
  }
  const {data:guestbookRow,error}=await supabase.from('guestbook_entries').insert({profile_id:profileId,author_id:state.profile.id,body,image_path:imagePath}).select('id').single();
  if(error){
    if(imagePath)await supabase.storage.from('avesso-recados').remove([imagePath]);
    if(btn){btn.disabled=false;btn.textContent='deixar recado';}
    return rateLimitToast(error,ownWall?'O recado não foi deixado na sua parede.':'O recado não foi deixado. Confirme se vocês ainda são amigos.');
  }
  if($('#guestbook-body'))$('#guestbook-body').value='';
  if($('#guestbook-image'))$('#guestbook-image').value='';
  if(btn){btn.disabled=false;btn.textContent='deixar recado';}
  if(!ownWall)dispatchPush('guestbook',guestbookRow?.id);
  toast('Recado deixado. A parede agora tem testemunhas.');
  trackAction('guestbook_post',ownWall?'profile':'public_profile',{profile_id:profileId,has_image:Boolean(file)});
  loadGuestbook(profileId,ownWall?'#profile-guestbook':'#public-guestbook-list');
}
async function deleteGuestbookEntry(id,imagePath,profileId,selector){
  if(!id||!confirm('Apagar este recado? Sem cerimônia de encerramento.'))return;
  const {error}=await supabase.from('guestbook_entries').delete().eq('id',id);
  if(error)return toast('O recado se recusa a sair da parede.');
  if(imagePath)await supabase.storage.from('avesso-recados').remove([imagePath]);
  loadGuestbook(profileId,selector);
}
async function openPublicProfile(userId){
  if(!userId)return;
  stopCornerMusic();
  if(userId===state.profile.id){document.querySelector('[data-app-tab="profile"]')?.click();return;}
  state.tab='public_profile';state.publicProfileId=userId;bumpView();
  document.querySelectorAll('[data-app-tab]').forEach(x=>x.classList.remove('active'));
  applyAppTabLayout();$('#feed-status').classList.add('hidden');
  const [profileRes,friendship]=await Promise.all([
    supabase.from('profiles').select('id,display_name,handle,bio,avatar_url,status_message,created_at,profile_wallpaper,presence_mode,last_seen,online_until,away_after_minutes,corner_music_url,corner_music_enabled,corner_music_title,corner_music_provider,listening_visible,chat_listening_visible,now_playing_title,now_playing_artist,now_playing_source,now_playing_url,now_playing_updated_at,now_playing_manual').eq('id',userId).maybeSingle(),
    getFriendshipWith(userId)
  ]);
  if(state.tab!=='public_profile'||state.publicProfileId!==userId)return;
  const p=profileRes.data;if(!p){$('#feed-list').innerHTML='<div class="feed-status">Este Canto não foi encontrado. Talvez tenha virado lenda urbana.</div>';return;}
  let friendControl='';
  if(!friendship)friendControl=`<button data-add-friend="${p.id}">＋ adicionar amigo</button>`;
  else if(friendship.status==='accepted')friendControl=`<button data-message-friend="${p.id}">↔ mensagem</button><button data-unfriend-public="${friendship.id}">− desfazer amizade</button>`;
  else if(friendship.status==='pending'&&friendship.addressee_id===state.profile.id)friendControl=`<button data-accept-public="${friendship.id}">aceitar amizade</button>`;
  else friendControl='<span class="friend-status">pedido enviado</span>';
  const guestbookComposer=friendship?.status==='accepted'
    ? '<div class="guestbook-composer"><textarea id="guestbook-body" maxlength="1200" placeholder="deixe um recado sem transformar isso em campanha..."></textarea><div><label class="guestbook-file">＋ imagem<input id="guestbook-image" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label><button id="guestbook-submit">deixar recado</button></div></div>'
    : '<div class="guestbook-locked">Recados são para amigos. Civilização mínima, aparentemente.</div>';
  $('#feed-list').innerHTML=`<section class="public-profile" style="--profile-wallpaper:url('${wallpaperUrl(p.profile_wallpaper)}')">
    <button id="back-from-profile" class="back-button">← voltar</button>
    <header class="public-profile-hero"><div class="public-profile-avatar">${avatarHtml(p.avatar_url,p.display_name)}</div><div class="public-profile-identity"><span class="section-code">CANTO // @${escapeHtml(p.handle)}</span><div class="public-profile-name-row"><h1>${identityNameHtml(p.id,p.display_name,'public-profile-name')}</h1><span class="public-presence"><i class="presence-dot ${presenceView(p).mode}"></i> ${presenceView(p).label}</span></div><p class="status-line">${escapeHtml(p.status_message||'sem mensagem de status')}</p><div class="public-profile-sound-row"><div id="public-now-playing">${nowPlayingHtml(p)}</div><div id="public-corner-music">${cornerMusicBadgeHtml(p)}</div></div><p class="public-profile-bio">${escapeHtml(p.bio||'Sem bio. Uma pessoa que conseguiu parar de digitar.')}</p><div class="public-profile-actions">${friendControl}<button class="report-profile-button" data-report-profile="${p.id}">⚑ denunciar</button></div></div></header>
    <section class="public-story-section">
      <span class="section-code">STORIES // AINDA NÃO EXPIRARAM</span>
      <h2>Stories de ${identityNameHtml(p.id,p.display_name)}</h2>
      <div id="public-story-list" class="profile-story-list"><p class="story-empty">checando o relógio...</p></div>
    </section>
    <section class="public-posts profile-posts-control">
      <div class="profile-posts-heading"><div><span class="section-code">PUBLICAÇÕES // O QUE DEIXOU NO FEED</span><h2>Publicações de ${identityNameHtml(p.id,p.display_name)}</h2><p>Somente o que foi publicado para a comunidade aparece aqui.</p></div></div>
      <div id="public-posts-list" class="profile-posts-list"><p class="profile-posts-empty">procurando publicações públicas...</p></div>
    </section>
    <section class="guestbook-section public-guestbook">
      <span class="section-code">RECADOS // ESCREVA NA PAREDE DE ALGUÉM</span>
      <h2>Recados para ${identityNameHtml(p.id,p.display_name)}</h2>
      <p>Uma relíquia social anterior ao “engajamento”. Texto, emoji, link e imagem. Só amigos podem escrever.</p>
      ${guestbookComposer}
      <div id="public-guestbook-list" class="guestbook-list"><p>carregando recados...</p></div>
    </section>
    <section class="public-album"><h2>Álbum de ${identityNameHtml(p.id,p.display_name)}</h2><div id="public-album" class="profile-album-grid"><p>abrindo gavetas...</p></div></section>
    <section class="public-media"><span class="section-code">MÍDIA // SOM & MOVIMENTO</span><h2>Mídia publicada por ${identityNameHtml(p.id,p.display_name)}</h2><div id="public-media-list" class="profile-media-grid"><p>procurando fitas...</p></div></section>
  </section>`;
  $('#back-from-profile').onclick=()=>document.querySelector('[data-app-tab="feed"]')?.click();
  $('[data-add-friend]')?.addEventListener('click',e=>requestFriend(e.currentTarget.dataset.addFriend));
  $('[data-accept-public]')?.addEventListener('click',async e=>{await answerFriendRequest(e.currentTarget.dataset.acceptPublic,true);openPublicProfile(userId);});
  $('[data-message-friend]')?.addEventListener('click',e=>openFriendChat(e.currentTarget.dataset.messageFriend));
  $('[data-unfriend-public]')?.addEventListener('click',async e=>{if(confirm('Desfazer amizade? Sem textão de despedida.')){await supabase.from('friendships').delete().eq('id',e.currentTarget.dataset.unfriendPublic);openPublicProfile(userId);}});
  $('[data-report-profile]')?.addEventListener('click',e=>reportUser(e.currentTarget.dataset.reportProfile));
  $('#guestbook-submit')?.addEventListener('click',()=>sendGuestbookEntry(userId));
  loadGuestbook(userId,'#public-guestbook-list');
  loadAlbum(userId,false);
  loadProfileMedia(userId,false,'#public-media-list');
  loadProfileStories(userId,'#public-story-list');
  loadProfilePosts(userId,'#public-posts-list');
  startCornerMusic(p);
  if(p.corner_music_url&&!p.corner_music_title){
    resolveMediaMetadata(p.corner_music_url).then(metadata=>{
      if(!metadata||state.tab!=='public_profile'||state.publicProfileId!==p.id)return;
      p.corner_music_title=metadata.title||p.corner_music_title;
      p.corner_music_provider=metadata.provider||p.corner_music_provider;
      refreshPublicCornerMusicControl(p);
    });
  }
}
function bindProfileLinks(){ /* links usam delegação global */ }
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-profile-id]');
  if(!el||!state.profile)return;
  e.preventDefault();e.stopPropagation();
  openPublicProfile(el.dataset.profileId);
});

$('#refresh-feed').onclick=()=>{ if(isFeedTab())loadFeed(); };
document.addEventListener('click',e=>{
  const target=e.target.closest('button,a,[data-app-tab]');
  if(!target||!state.profile)return;
  const label=(target.dataset.appTab||target.id||target.textContent||target.tagName).trim().slice(0,60);
  if(label){
    trackAction('screen_action',state.tab,{control:label});
    const worldSurface=!['tower','plaza'].includes(state.tab);
    const noisySurface=target.closest('.dm-floating-window,.social-notifications,dialog,form,.guestbook-composer,.plaza-chat-room');
    if(worldSurface&&!noisySurface){
      setTimeout(()=>maybeWorldCharacter('screen_action',{action_type:label,surface:state.tab,metadata:{control:label}},.10,180000),650);
      setTimeout(()=>maybeAqueleReaction('aquele_observed',{control:label,surface:state.tab},{chance:.12,cooldown:5*60*1000}),900);
    }
  }
},{passive:true});

function subscribeRealtime(){
  supabase.channel('avesso-feed')
    .on('postgres_changes',{event:'*',schema:'public',table:'posts'},()=>scheduleFeedRefresh())
    .on('postgres_changes',{event:'*',schema:'public',table:'responses'},()=>scheduleFeedRefresh())
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'world_settings'},payload=>{
      state.world.settings=payload.new||state.world.settings;
      setWorldModeLabel();
      toast(state.world.settings?.world_interventions_enabled?'AVESSO.SYS: interferências liberadas. Péssima hora para perder o 404 de vista.':'AVESSO.SYS: interferências visuais suspensas.');
    })
    .on('postgres_changes',{event:'*',schema:'public',table:'world_events'},payload=>{
      const event=payload.new||{};
      if(event.status!=='active')return;
      if(event.config?.creator==='rei_engajamento'){
        renderTowerEventCard(event);
        if(state.tab==='tower')renderTowerPage();
        if(event.config?.importance==='important'){
          socialNotify({title:'♛ Torre do Engajamento',body:event.title||'O Rei publicou algo que, contra as probabilidades, merece atenção.',avatar:characterArtAvatar('rei_engajamento'),kind:'world',target:{type:'tab',id:'tower'}});
        }
        return;
      }
      if(event.config?.importance==='important')toast(`EVENTO DO MUNDO // ${event.title}`);
    })
    .on('postgres_changes',{event:'*',schema:'public',table:'post_reactions'},()=>scheduleFeedRefresh())
    .on('postgres_changes',{event:'*',schema:'public',table:'profile_media'},payload=>{
      const row=payload.new?.user_id?payload.new:(payload.old||{});
      if(state.tab==='profile'&&row.user_id===state.profile?.id)loadProfileMedia(state.profile.id,true,'#profile-media-list');
      if(state.tab==='public_profile'&&row.user_id===state.publicProfileId)loadProfileMedia(state.publicProfileId,false,'#public-media-list');
    })
    .on('postgres_changes',{event:'*',schema:'public',table:'guestbook_entries'},payload=>{
      const row=payload.new?.profile_id?payload.new:(payload.old||{});
      if(state.tab==='profile'&&row.profile_id===state.profile?.id)loadGuestbook(state.profile.id,'#profile-guestbook');
      if(state.tab==='public_profile'&&row.profile_id===state.publicProfileId)loadGuestbook(state.publicProfileId,'#public-guestbook-list');
    })
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'character_interactions'},payload=>{
      const row=payload.new||{};
      if(row.trigger_type==='plaza_chat')return;
      if(['music_changed','browser_tab_changed','aquele_observed'].includes(row.trigger_type))return;
      if(row.user_id&&row.user_id!==state.profile?.id&&row.visibility!=='world')return;
      const c=state.world.charactersById[row.character_id];
      if(state.tab==='plaza'&&c?.slug!=='npc')return;
      if(state.tab==='tower'&&c?.slug!=='rei_engajamento')return;
      if(c?.slug==='rei_engajamento'&&row.trigger_type==='king_broadcast')return;
      if(c)showEncounter({character:c,interaction:{id:row.id,body:row.body,source:row.source}});
    })
    .subscribe(status=>{
      if(status==='SUBSCRIBED'&&navigator.onLine)setConnectionHealth('online','','feed');
      else if(['CHANNEL_ERROR','TIMED_OUT'].includes(status)&&navigator.onLine)setConnectionHealth('reconnecting','','feed');
    });
}

function showAuthLinkError(){
  const query=new URLSearchParams(window.location.search);
  const hash=new URLSearchParams(window.location.hash.replace(/^#/,''));
  const errorCode=hash.get('error_code')||query.get('error_code');
  const error=hash.get('error')||query.get('error');
  if(!errorCode&&!error)return;
  window.history.replaceState(null,'',window.location.pathname);
  setAuthMode('login');
  const expired=errorCode==='otp_expired'||errorCode==='otp_disabled'||errorCode==='invalid_token';
  $('#auth-message').textContent=expired?'O link de confirmação expirou ou já foi usado. Se você já confirmou, entre com sua senha; caso contrário, solicite um novo link na aba de cadastro.':'Não foi possível concluir a confirmação. Tente entrar com a senha; caso ainda não tenha confirmado, solicite um novo link na aba de cadastro.';
  if(!$('#auth-dialog').open)openCompatDialog($('#auth-dialog'));
}

// Boot não bloqueia em rede lenta: settings/identity/overrides têm
// teto de 5s e a sessão entra mesmo se algum deles travar.
const bootCap=(promise,ms=5000)=>Promise.race([Promise.resolve(promise).catch(()=>null),new Promise(resolve=>setTimeout(()=>resolve(null),ms))]);
// Settings/identity/overrides são secundários: não seguram a sessão
// nem o feed. Rodam em paralelo com teto, sem await no caminho crítico.
Promise.allSettled([bootCap(loadSiteSettings()),bootCap(loadIdentityRegistry())])
  .then(()=>{if(state.feedLoadedPosts?.length)renderFeed(state.feedLoadedPosts,feedThreadSnapshot);return bootCap(loadSiteOverrides());}).catch(()=>{});
// Sessão com retry: getSession pode pendurar no lock de auth disputado
// entre abas; desistir na primeira tentativa deixava o aparelho em
// "conectando..." sem feed e sem nav (mobileleve1). Tenta de novo
// enquanto houver token salvo; sem sessão de verdade, volta para a
// landing (leaveApp remove o anti-flash) em vez de tela morta.
async function bootSession(){
  for(let attempt=0;attempt<4;attempt++){
    const result=await bootCap(supabase.auth.getSession(),4000);
    const session=result?.data?.session||state.session||null;
    if(session){state.session=session;state.loginFxOrigin=state.loginFxOrigin||'restored';enterApp();return;}
    let hasToken=false;
    try{const raw=JSON.parse(localStorage.getItem('sb-uibhdikfgjnzljhuflxx-auth-token')||'null');hasToken=!!(raw&&(raw.access_token||raw.refresh_token));}catch{}
    if(!hasToken)break;
    await new Promise(resolve=>setTimeout(resolve,700));
  }
  if(!state.session){leaveApp();showAuthLinkError();}
}
bootSession();
