/* AVESSO Mobile UX Layer
   Additive and fail-safe: this file never blocks app.js/mobile.js boot. */
(() => {
  'use strict';

  const MQ='(max-width: 820px)';
  const PRIMARY=['feed','plaza','messages','profile'];
  const isMobile=()=>window.matchMedia?.(MQ).matches;
  const q=(s,r=document)=>r.querySelector(s);
  const qa=(s,r=document)=>[...r.querySelectorAll(s)];
  const vibrate=(p=8)=>{try{navigator.vibrate?.(p);}catch{}};
  // Escrita de classe sem mudança gera mutação e realimenta os
  // observers do syncAll: toda escrita de sync é só-se-mudou.
  const setClass=(el,name,on)=>{if(el&&el.classList.contains(name)!==Boolean(on))el.classList.toggle(name,Boolean(on));};

  let installPrompt=null;
  let composerBound=false;
  let draftBound=false;
  let pullStart=null;
  let swipeStart=null;
  let notificationRows=[];
  let currentNotificationKey='';
  let notificationFilter='all';
  let notificationGroups=new Map();
  let ownProfileTab='canto';
  let publicProfileTab='canto';
  let feedMoreObserver=null;
  let observedLoadMore=null;
  let syncQueued=false;
  let feedLoadingSince=0;
  let feedLoadingWatchdog=null;

  const escapeHtml=(value='')=>String(value).replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'
  }[c]));

  function userKey(){
    const handle=String(q('#nav-handle')?.textContent||'anon').trim().replace(/^@/,'')||'anon';
    return 'avesso_mobile_center_v1:'+handle;
  }

  function loadNotifications(){
    const key=userKey();
    if(key===currentNotificationKey)return;
    currentNotificationKey=key;
    try{
      const parsed=JSON.parse(localStorage.getItem(key)||'[]');
      const cutoff=Date.now()-30*24*60*60*1000;
      notificationRows=Array.isArray(parsed)?parsed.filter(row=>Number(row?.createdAt||0)>=cutoff).slice(0,100):[];
    }catch{notificationRows=[];}
    renderNotificationBadge();
    renderNotificationCenter();
  }

  function persistNotifications(){
    try{localStorage.setItem(currentNotificationKey||userKey(),JSON.stringify(notificationRows.slice(0,100)));}catch{}
  }

  function unreadCount(){
    return notificationRows.filter(x=>!x.read).length;
  }

  function timeAgo(ts){
    const seconds=Math.max(0,Math.floor((Date.now()-Number(ts||Date.now()))/1000));
    if(seconds<60)return'agora';
    const minutes=Math.floor(seconds/60);
    if(minutes<60)return minutes+'min';
    const hours=Math.floor(minutes/60);
    if(hours<24)return hours+'h';
    return Math.floor(hours/24)+'d';
  }

  function destinationFor(kind='interaction'){
    if(kind==='message'||kind==='attention')return'messages';
    if(kind==='friend'||kind==='guestbook'||kind==='photo')return'profile';
    return'feed';
  }

  function openDestination(kind){
    closeNotificationCenter();
    const tab=destinationFor(kind);
    q('[data-app-tab="'+tab+'"]')?.click();
  }

  function targetFromUrl(url=''){
    try{
      const parsed=new URL(url,location.href);
      const open=parsed.searchParams.get('open');
      const id=parsed.searchParams.get('id');
      if(open&&id&&/^(post|story|photo|chat|profile|tab)$/i.test(open))return{type:open.toLowerCase(),id};
      const hash=parsed.hash.replace(/^#/,'');
      const match=hash.match(/^(post|story|photo|chat|profile|tab)\/([^/?#]+)/i);
      return match?{type:match[1].toLowerCase(),id:decodeURIComponent(match[2])}:null;
    }catch{return null;}
  }

  function rememberNotification(detail={}){
    loadNotifications();
    const createdAt=Number(detail.createdAt||Date.now());
    const kind=String(detail.kind||'interaction');
    const title=String(detail.title||'AVESSO').slice(0,140);
    const body=String(detail.body||'').slice(0,260);
    const avatar=String(detail.avatar||'').slice(0,1200);
    const target=detail.target||targetFromUrl(detail.url)||null;
    const targetKey=target?.type&&target?.id?`${target.type}:${target.id}`:'';
    const dedupeKey=String(detail.dedupeKey||[kind,targetKey,title,body].join('|')).toLowerCase();
    const existingIndex=notificationRows.findIndex(row=>
      row.dedupeKey===dedupeKey&&
      createdAt-Number(row.createdAt||0)<15000
    );
    if(existingIndex>=0){
      const existing=notificationRows.splice(existingIndex,1)[0];
      notificationRows.unshift({
        ...existing,
        kind,title,body,avatar,target,dedupeKey,
        createdAt,
        read:false,
        repeat:Number(existing.repeat||1)+1
      });
    }else{
      notificationRows.unshift({
        id:String(createdAt)+'-'+Math.random().toString(36).slice(2,7),
        kind,title,body,avatar,createdAt,target,dedupeKey,
        read:false,
        repeat:1
      });
    }
    notificationRows=notificationRows.slice(0,100);
    persistNotifications();
    renderNotificationBadge();
    renderNotificationCenter();
  }

  function ensureNotificationCenter(){
    let sheet=q('#mobile-ux-notification-center');
    if(sheet)return sheet;
    sheet=document.createElement('section');
    sheet.id='mobile-ux-notification-center';
    sheet.className='mobile-ux-notification-center hidden';
    sheet.setAttribute('role','dialog');
    sheet.setAttribute('aria-modal','false');
    sheet.setAttribute('aria-label','Central de notificações');
    sheet.setAttribute('aria-hidden','true');
    sheet.innerHTML=`
      <header>
        <div><small>AVESSO // NOTIFICAÇÕES</small><b>aconteceu enquanto você tinha uma vida</b></div>
        <button type="button" data-mobile-center-close aria-label="Fechar">×</button>
      </header>
      <nav class="mobile-ux-notification-filters">
        <button type="button" class="active" data-notification-filter="all">tudo</button>
        <button type="button" data-notification-filter="messages">mensagens</button>
        <button type="button" data-notification-filter="reactions">reações</button>
        <button type="button" data-notification-filter="people">pessoas</button>
      </nav>
      <div class="mobile-ux-notification-list"></div>
      <footer><button type="button" data-mobile-center-read>✓ marcar tudo</button><button type="button" data-mobile-center-clear>limpar histórico</button></footer>`;
    document.body.appendChild(sheet);
    q('[data-mobile-center-close]',sheet).onclick=closeNotificationCenter;
    qa('[data-notification-filter]',sheet).forEach((button,index)=>button.setAttribute('aria-pressed',String(index===0)));
    qa('[data-notification-filter]',sheet).forEach(button=>button.onclick=()=>{
      notificationFilter=button.dataset.notificationFilter||'all';
      qa('[data-notification-filter]',sheet).forEach(x=>{
        const active=x===button;
        x.classList.toggle('active',active);
        x.setAttribute('aria-pressed',String(active));
      });
      renderNotificationCenter();
    });
    q('[data-mobile-center-read]',sheet).onclick=()=>{
      notificationRows.forEach(row=>row.read=true);
      persistNotifications();
      renderNotificationCenter();
      renderNotificationBadge();
    };
    q('[data-mobile-center-clear]',sheet).onclick=()=>{
      notificationRows=[];
      persistNotifications();
      renderNotificationCenter();
      renderNotificationBadge();
    };
    sheet.addEventListener('click',e=>{
      // ✓ por item (como no drawer desktop): marca lida sem sair
      // da central. Abrir o item também marca — e navega.
      const mark=e.target.closest('[data-mobile-mark-one]');
      if(mark){
        const group=notificationGroups.get(mark.dataset.mobileMarkOne);
        (group?.ids||[mark.dataset.mobileMarkOne]).forEach(id=>{
          const row=notificationRows.find(x=>x.id===id);
          if(row)row.read=true;
        });
        persistNotifications();
        renderNotificationCenter();
        renderNotificationBadge();
        return;
      }
      const item=e.target.closest('[data-mobile-notification-id]');
      if(!item)return;
      const group=notificationGroups.get(item.dataset.mobileNotificationId);
      const row=notificationRows.find(x=>x.id===item.dataset.mobileNotificationId);
      if(!row)return;
      (group?.ids||[row.id]).forEach(id=>{
        const member=notificationRows.find(x=>x.id===id);
        if(member)member.read=true;
      });
      persistNotifications();
      renderNotificationBadge();
      closeNotificationCenter();
      if(row.target)window.dispatchEvent(new CustomEvent('avesso:open-target',{detail:{target:row.target}}));
      else openDestination(row.kind);
    });
    sheet.addEventListener('keydown',e=>{
      if(e.key==='Escape')closeNotificationCenter();
    });
    return sheet;
  }

  function renderNotificationCenter(){
    const sheet=q('#mobile-ux-notification-center');
    if(!sheet)return;
    const list=q('.mobile-ux-notification-list',sheet);
    if(!list)return;
    const filtered=notificationRows.filter(row=>{
      if(notificationFilter==='messages')return row.kind==='message'||row.kind==='attention';
      if(notificationFilter==='reactions')return ['interaction','story','photo'].includes(row.kind);
      if(notificationFilter==='people')return row.kind==='friend'||row.kind==='guestbook';
      return true;
    });
    const readAll=q('[data-mobile-center-read]',sheet);
    const clearAll=q('[data-mobile-center-clear]',sheet);
    if(readAll)readAll.disabled=!notificationRows.some(row=>!row.read);
    if(clearAll)clearAll.disabled=!notificationRows.length;
    if(!filtered.length){
      notificationGroups=new Map();
      list.innerHTML='<div class="mobile-ux-notification-empty"><b>Nada aqui.</b><span>O filtro encontrou paz — ou o AVESSO está fingindo normalidade.</span></div>';
      return;
    }
    const icons={message:'↔',attention:'⚡',friend:'+',guestbook:'▤',story:'◫',photo:'▧',interaction:'♥'};
    const groups=[];
    const index=new Map();
    filtered.forEach(row=>{
      const canGroup=['interaction','story','photo'].includes(row.kind)&&row.target?.type&&row.target?.id;
      const key=canGroup?`${row.kind}:${row.target.type}:${row.target.id}`:`row:${row.id}`;
      if(canGroup&&index.has(key)){
        const group=groups[index.get(key)];
        group.count++;
        group.ids.push(row.id);
        group.read=group.read&&row.read;
        if(row.createdAt>group.createdAt){group.createdAt=row.createdAt;group.body=row.body;group.id=row.id;}
      }else{
        index.set(key,groups.length);
        groups.push({...row,count:1,ids:[row.id]});
      }
    });
    notificationGroups=new Map(groups.map(group=>[group.id,group]));
    list.innerHTML=groups.map(row=>{
      const groupedTitle=row.count>1?`${row.count} interações recentes`:row.title;
      const mark=row.read
        ?'<span class="mobile-ux-notification-read-state" aria-label="Lida">✓</span>'
        :`<button type="button" class="mobile-ux-notification-read" data-mobile-mark-one="${row.id}" aria-label="Marcar como lida" title="Marcar como lida">✓</button>`;
      return `<article class="mobile-ux-notification-item ${row.read?'read':'unread'}">
        <button type="button" class="mobile-ux-notification-open" data-mobile-notification-id="${row.id}">
          <i aria-hidden="true">${icons[row.kind]||'•'}</i>
          <span><b>${escapeHtml(groupedTitle)}</b>${row.body?`<em>${escapeHtml(row.body)}</em>`:''}<small>${timeAgo(row.createdAt)}${row.read?'':' · não lida'}</small></span>
        </button>
        ${mark}
      </article>`;
    }).join('');
  }

  function renderNotificationBadge(){
    const count=unreadCount();
    const more=q('.mobile-nav-more');
    setClass(more,'has-notice',count>0);
    const row=q('[data-mobile-ux-notifications]');
    const badge=row?.querySelector('b');
    if(badge){
      const badgeText=count>99?'99+':String(count);
      if(badge.textContent!==badgeText)badge.textContent=badgeText;
      setClass(badge,'hidden',count===0);
    }
    const topBadge=q('[data-mobile-topbar-badge]');
    if(topBadge){
      const topText=count>99?'99+':String(count);
      if(topBadge.textContent!==topText)topBadge.textContent=topText;
      setClass(topBadge,'hidden',count===0);
    }
    const bell=q('[data-mobile-topbar-notifications]');
    if(bell){
      const bellLabel=count>0?('Notificações, '+count+' não lida'+(count===1?'':'s')):'Notificações';
      if(bell.getAttribute('aria-label')!==bellLabel)bell.setAttribute('aria-label',bellLabel);
    }
  }

  function openNotificationCenter(){
    loadNotifications();
    dismissBaseMoreSheet();
    const sheet=ensureNotificationCenter();
    // Abrir NÃO marca tudo como lido (antes marcava: o selo sumia
    // sem a pessoa ler nada e "marcar tudo" era enfeite). Lida é
    // por item (✓), ao abrir o item, ou no rodapé — como no desktop.
    renderNotificationCenter();
    renderNotificationBadge();
    sheet.classList.remove('hidden');
    sheet.setAttribute('aria-hidden','false');
    requestAnimationFrame(()=>sheet.classList.add('open'));
    document.body.classList.add('mobile-ux-sheet-open');
    q('[data-mobile-center-close]',sheet)?.focus({preventScroll:true});
    vibrate(10);
  }

  function closeNotificationCenter(){
    const sheet=q('#mobile-ux-notification-center');
    if(!sheet)return;
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden','true');
    document.body.classList.remove('mobile-ux-sheet-open');
    setTimeout(()=>sheet.classList.add('hidden'),170);
  }

  function enhanceMoreSheet(){
    if(!isMobile())return;
    const sheet=q('#avesso-mobile-more-sheet');
    if(!sheet)return;
    if(!q('[data-mobile-ux-notifications]',sheet)){
      const permission=q('[data-mobile-notifications]',sheet);
      // Repaginação 2026-12-10: o sheet tinha 12+ linhas sem nenhuma
      // separação. As linhas do mobile-ux ganham 2 seções com rótulo:
      // FERRAMENTAS (buscar/agora/central/tema/instalar) e CONTA
      // (desconectar). LUGARES é o rótulo da grade base (mobile.js).
      const toolsHeader=document.createElement('div');
      toolsHeader.className='mobile-more-section';
      toolsHeader.textContent='FERRAMENTAS // o que dá pra fazer';
      permission?.before(toolsHeader);

      const search=document.createElement('button');
      search.type='button';
      search.className='mobile-notification-row mobile-ux-search-link';
      search.innerHTML='<i>⌕</i><span>BUSCAR.EXE</span>';
      search.onclick=()=>{dismissBaseMoreSheet();window.dispatchEvent(new CustomEvent('avesso:open-search'));};
      permission?.before(search);

      const now=document.createElement('button');
      now.type='button';
      now.className='mobile-notification-row mobile-ux-now-link';
      now.innerHTML='<i>◉</i><span>AGORA.EXE // ao vivo</span>';
      now.onclick=()=>{dismissBaseMoreSheet();window.dispatchEvent(new CustomEvent('avesso:open-now'));};
      permission?.before(now);

      const center=document.createElement('button');
      center.type='button';
      center.className='mobile-notification-row mobile-ux-center-link';
      center.dataset.mobileUxNotifications='1';
      center.innerHTML='<i>▤</i><span>central de notificações</span><b class="hidden">0</b>';
      center.onclick=openNotificationCenter;
      permission?.before(center);

      // Tema verde/roxo no mobile: o botão do nav não existe aqui (o nav
      // vira barra inferior e o botão era display:none). A linha fica no
      // menu "mais", preenchida como o botão da tela de login. O rótulo
      // vive num span para o avesso-ui.js atualizar sem apagar o ícone.
      // Não fecha o menu ao clicar: o tema muda na hora, visível atrás.
      const theme=document.createElement('button');
      theme.type='button';
      theme.className='mobile-notification-row mobile-ux-theme-row';
      theme.dataset.avessoThemeToggle='';
      theme.setAttribute('aria-label','Alternar tema: verde, roxo e neon');
      theme.innerHTML='<i>◐</i><span data-avesso-theme-label>tema: verde</span>';
      try{theme.querySelector('[data-avesso-theme-label]').textContent='tema: '+(window.getAvessoTheme?.()||'verde');}catch{}
      permission?.before(theme);

      const install=document.createElement('button');
      install.type='button';
      install.className='mobile-notification-row mobile-ux-install hidden';
      install.dataset.mobileUxInstall='1';
      install.innerHTML='<i>▣</i><span>instalar AVESSO no celular</span>';
      install.onclick=async()=>{
        if(!installPrompt)return;
        vibrate(12);
        try{
          installPrompt.prompt();
          await installPrompt.userChoice;
        }catch{}
        installPrompt=null;
        syncInstallButton();
      };
      permission?.before(install);

      // Desconectar no mobile: o .nav-logout da sidebar é display:none
      // abaixo de 760px (styles.css) e no mobile.css, e o "seu canto"
      // só tem "encerrar outras sessões" (mantém ESTA sessão) — ou
      // seja, não havia nenhuma forma de sair da conta no celular.
      // A linha fica por último no menu "mais", no mesmo estilo das
      // outras linhas de atalho. Não duplica a lógica de saída: o
      // clique aciona o #logout do desktop (markPresenceOffline +
      // supabase.auth.signOut, sem confirmação — igual ao desktop),
      // então o comportamento não pode divergir. O menu fecha antes
      // para o sheet não ficar por cima da tela de login. Fica DEPOIS
      // da linha de permissão de notificações do celular (a linha
      // base, que é uma ferramenta), sob o rótulo CONTA.
      const logout=document.createElement('button');
      logout.type='button';
      logout.className='mobile-notification-row mobile-ux-logout-row';
      logout.dataset.mobileUxLogout='1';
      logout.innerHTML='<i>×</i><span>desconectar</span>';
      logout.onclick=()=>{dismissBaseMoreSheet();document.querySelector('#logout')?.click();};
      const accountHeader=document.createElement('div');
      accountHeader.className='mobile-more-section';
      accountHeader.textContent='CONTA // sair daqui';
      permission?.after(accountHeader);
      accountHeader.after(logout);
    }
    const adminVisible=!q('#admin-nav-button')?.classList.contains('hidden');
    let health=q('[data-mobile-ux-health]',sheet);
    if(adminVisible&&!health){
      health=document.createElement('button');
      health.type='button';
      health.className='mobile-notification-row mobile-ux-health-link';
      health.dataset.mobileUxHealth='1';
      health.innerHTML='<i>＋</i><span>HEALTH.EXE // saúde do sistema</span>';
      health.onclick=()=>{dismissBaseMoreSheet();window.dispatchEvent(new CustomEvent('avesso:open-health'));};
      q('[data-mobile-notifications]',sheet)?.before(health);
    }else if(health){
      setClass(health,'hidden',!adminVisible);
    }
    // A linha de tema pode ter sido criada antes do avesso-ui.js carregar
    // (o módulo roda antes do DOMContentLoaded; o menu é montado depois):
    // a vinculação é idempotente, então pode rodar a cada sync.
    window.avessoBindThemeToggles?.();
    renderNotificationBadge();
    syncInstallButton();
  }

  function syncInstallButton(){
    const button=q('[data-mobile-ux-install]');
    if(!button)return;
    const standalone=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true;
    setClass(button,'hidden',standalone||!installPrompt);
  }

  function draftKey(){
    return 'avesso_post_draft_v1:'+String(q('#nav-handle')?.textContent||'anon').replace(/^@/,'');
  }
  function bindComposerDraft(){
    if(draftBound)return;
    const body=q('#post-body');if(!body)return;
    draftBound=true;
    try{
      const saved=JSON.parse(localStorage.getItem(draftKey())||'null');
      if(saved?.body&&!body.value)body.value=String(saved.body).slice(0,420);
    }catch{}
    body.addEventListener('input',()=>{
      try{
        const value=body.value||'';
        if(value.trim())localStorage.setItem(draftKey(),JSON.stringify({body:value,savedAt:Date.now()}));
        else localStorage.removeItem(draftKey());
      }catch{}
    });
    q('#publish-post')?.addEventListener('click',()=>{
      let tries=0;
      const timer=setInterval(()=>{
        tries++;
        if(!String(body.value||'').trim()){
          clearInterval(timer);
          try{localStorage.removeItem(draftKey());}catch{}
        }else if(tries>20)clearInterval(timer);
      },120);
    });
  }

  function syncNetworkIndicator(){
    if(!isMobile())return;
    let el=q('#mobile-network-state');
    if(!el){
      el=document.createElement('div');
      el.id='mobile-network-state';
      el.className='mobile-network-state hidden';
      document.body.appendChild(el);
    }
    const offline=navigator.onLine===false;
    setClass(el,'hidden',!offline);
    const netText=offline?'SEM REDE // usando o que ficou salvo neste aparelho':'';
    if(el.textContent!==netText)el.textContent=netText;
    setClass(document.body,'avesso-offline',offline);
  }

  // Topbar compacto mobile (PR D, 11/12; conceito aprovado:
  // logo + busca + sino). Integrado à .feed-header existente —
  // que já é sticky no feed — em vez de uma barra nova: nenhuma
  // altura extra empurra o primeiro post da PR A para baixo.
  // No feed, o h1 ("Quem precisa ser visto?") repete o launcher
  // logo abaixo; ele fica só para leitor de tela e a marca ocupa
  // o lugar. Em "sem resposta"/"o que você deu" o título continua
  // visível (trunca) e busca/sino seguem no topo. Nas telas em
  // que a feed-header some (praça, Canto, amigos...), o topbar
  // some junto — busca e central continuam na folha "mais".
  // Tema/desconectar NÃO duplicam aqui: vivem na folha "mais".
  function ensureMobileTopbar(){
    if(!isMobile())return;
    const header=q('.feed-column>.feed-header');
    if(!header||q('.mobile-topbar-actions',header))return;
    const brand=document.createElement('button');
    brand.type='button';
    brand.className='mobile-topbar-brand';
    brand.dataset.mobileTopbarHome='1';
    brand.setAttribute('aria-label','AVESSO — voltar para cuidar');
    brand.innerHTML='<span class="brand-mark" aria-hidden="true">▼</span><b aria-hidden="true">AVESSO</b>';
    brand.onclick=()=>{vibrate(6);q('.app-nav [data-app-tab="feed"]')?.click();};
    header.prepend(brand);

    const actions=document.createElement('div');
    actions.className='mobile-topbar-actions';
    actions.innerHTML=`
      <button type="button" class="mobile-topbar-btn" data-mobile-topbar-search aria-label="Buscar no AVESSO" title="Buscar">⌕</button>
      <button type="button" class="mobile-topbar-btn mobile-topbar-bell" data-mobile-topbar-notifications aria-label="Notificações" title="Notificações">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
        <b class="mobile-topbar-badge hidden" data-mobile-topbar-badge>0</b>
      </button>`;
    const refresh=q('#refresh-feed',header);
    if(refresh)header.insertBefore(actions,refresh);
    else header.appendChild(actions);
    q('[data-mobile-topbar-search]',actions).onclick=()=>{
      vibrate(6);
      window.dispatchEvent(new CustomEvent('avesso:open-search'));
    };
    q('[data-mobile-topbar-notifications]',actions).onclick=()=>{vibrate(6);openNotificationCenter();};
    renderNotificationBadge();
  }

  function ensureComposerLauncher(){
    if(!isMobile())return;
    const composer=q('.composer');
    const stories=q('#stories-zone');
    if(!composer||!stories)return;

    setClass(composer,'mobile-ux-composer',true);

    if(!q('.mobile-ux-composer-head',composer)){
      const head=document.createElement('header');
      head.className='mobile-ux-composer-head';
      head.innerHTML='<div><small>POST.EXE</small><b>coloque alguma coisa no mundo</b></div><button type="button" aria-label="Fechar">×</button>';
      q('button',head).onclick=closeComposer;
      composer.prepend(head);
    }

    let launcher=q('#mobile-ux-composer-launcher');
    if(!launcher){
      launcher=document.createElement('button');
      launcher.id='mobile-ux-composer-launcher';
      launcher.type='button';
      launcher.className='mobile-ux-composer-launcher';
      launcher.setAttribute('aria-label','Publicar: texto, foto, GIF, música ou vídeo');
      launcher.innerHTML='<span class="mobile-ux-launcher-avatar">▼</span><span><b>Quem precisa ser visto?</b></span><i>＋</i>';
      stories.insertAdjacentElement('afterend',launcher);
      launcher.onclick=openComposer;
    }

    syncLauncherAvatar();
    syncComposerVisibility();

    if(!composerBound){
      composerBound=true;
      q('#publish-post')?.addEventListener('click',()=>{
        let checks=0;
        const timer=setInterval(()=>{
          checks++;
          const body=String(q('#post-body')?.value||'').trim();
          const fileCount=q('#post-image')?.files?.length||0;
          const gif=String(q('#post-gif-url')?.value||'').trim();
          const media=String(q('#post-media-link')?.value||'').trim();
          if(!body&&!fileCount&&!gif&&!media){
            clearInterval(timer);
            closeComposer();
          }else if(checks>18)clearInterval(timer);
        },140);
      });
    }
  }

  function syncLauncherAvatar(){
    const target=q('.mobile-ux-launcher-avatar');
    const source=q('#nav-avatar');
    // Só escreve se mudou: innerHTML incondicional a cada syncAll
    // gerava mutação -> observer -> syncAll em loop a cada frame,
    // saturando a thread principal no celular (feed nunca renderiza).
    if(target&&source&&target.innerHTML!==source.innerHTML)target.innerHTML=source.innerHTML;
  }

  function onFeed(){
    return document.body.classList.contains('avesso-feed-home')&&!q('#app-view')?.classList.contains('hidden');
  }

  function syncComposerVisibility(){
    const launcher=q('#mobile-ux-composer-launcher');
    const composer=q('.mobile-ux-composer');
    if(!launcher||!composer)return;
    const visible=onFeed();
    setClass(launcher,'hidden',!visible);
    if(!visible)closeComposer();
  }

  function openComposer(){
    const composer=q('.mobile-ux-composer');
    if(!composer||!onFeed())return;
    closeNotificationCenter();
    q('#avesso-mobile-more-sheet')?.classList.remove('open');
    setClass(composer,'mobile-ux-open',true);
    setClass(document.body,'mobile-ux-composer-open',true);
    setClass(document.body,'mobile-ux-sheet-open',true);
    vibrate(9);
    setTimeout(()=>q('#post-body')?.focus(),110);
  }

  function closeComposer(){
    const composer=q('.mobile-ux-composer');
    setClass(composer,'mobile-ux-open',false);
    setClass(document.body,'mobile-ux-composer-open',false);
    setClass(document.body,'mobile-ux-sheet-open',false);
  }

  // =========================================================
  // Reformulação 2026-12-11 (PR C): perfil/Canto em abas de
  // verdade. Antes: 7 seções colapsáveis empilhadas numa
  // rolagem única (auditoria item 6) — as "abas" não trocavam
  // de tela. Agora uma barra de abas rolável troca o painel:
  // só o painel ativo fica visível. Nenhum nó muda de lugar
  // (IDs/handlers do app.js intactos): as seções são marcadas
  // com data-mobile-profile-panel e as inativas somem por
  // CSS+hidden, só <=820px. Ajustes (perfil/senha/privacidade,
  // wallpaper, trilha, bloqueados e preferências do mundo —
  // esta última é irmã de .profile-control no #feed-list)
  // viram painel próprio, fora da rolagem principal.
  // Inventário genérico (itens do mercado) continua existindo
  // como aba própria. Sem emblemas: o sistema foi removido.
  // =========================================================
  const OWN_PROFILE_TABS=[
    {key:'canto',label:'publicações',selectors:['.profile-story-section','.profile-posts-control']},
    {key:'album',label:'álbum',selectors:['.profile-album-control','.profile-media-control']},
    {key:'recados',label:'recados',selectors:['.guestbook-own']},
    {key:'pessoas',label:'amigos',selectors:['.friends-control']},
    {key:'inventario',label:'inventário',selectors:['.inventory-control']},
    {key:'ajustes',label:'ajustes',selectors:['.profile-settings-grid','.wallpaper-control','.corner-music-control','.blocked-control','.world-preferences']}
  ];
  const PUBLIC_PROFILE_TABS=[
    {key:'canto',label:'publicações',selectors:['.public-story-section','.public-posts']},
    {key:'recados',label:'recados',selectors:['.public-guestbook']},
    {key:'album',label:'álbum',selectors:['.public-album','.public-media']}
  ];

  function setAttrIfChanged(el,name,value){
    if(el.getAttribute(name)!==value)el.setAttribute(name,value);
  }

  function profileTabPanels(root,tabs){
    const panels=[];
    tabs.forEach(tab=>{
      tab.selectors.forEach(sel=>{
        // .world-preferences mora fora de .profile-control
        // (irmã no #feed-list): procura no root e, se não
        // achar, no documento — sem mover o nó.
        const el=q(sel,root)||q(sel);
        if(el&&!panels.some(panel=>panel.el===el))panels.push({key:tab.key,el});
      });
    });
    return panels;
  }

  function activateProfileTab(root,tabs,key,{remember}={}){
    if(!tabs.some(tab=>tab.key===key))key=tabs[0].key;
    if(root.dataset.mobileProfileActive!==key)root.dataset.mobileProfileActive=key;
    if(remember)remember(key);
    qa('[data-mobile-profile-tab]',root).forEach(button=>{
      const active=button.dataset.mobileProfileTab===key;
      setClass(button,'active',active);
      setAttrIfChanged(button,'aria-selected',String(active));
      const tabIndex=active?0:-1;
      if(button.tabIndex!==tabIndex)button.tabIndex=tabIndex;
    });
    profileTabPanels(root,tabs).forEach(({key:panelKey,el})=>{
      const active=panelKey===key;
      if(el.dataset.mobileProfilePanel!==panelKey)el.dataset.mobileProfilePanel=panelKey;
      setClass(el,'mobile-ux-panel-active',active);
      setClass(el,'mobile-ux-collapsed',false);
      if(el.hidden===active)el.hidden=!active;
      if(active)el.removeAttribute('aria-hidden');
      else setAttrIfChanged(el,'aria-hidden','true');
    });
    return key;
  }

  function ensureProfileTabs(root,hero,tabs,{label,initial,remember,onActivate}){
    let bar=q('.mobile-ux-profile-tabs',root);
    if(!bar){
      bar=document.createElement('nav');
      bar.className='mobile-ux-profile-tabs';
      bar.setAttribute('role','tablist');
      bar.setAttribute('aria-label',label);
      tabs.forEach(tab=>{
        const button=document.createElement('button');
        button.type='button';
        button.className='mobile-ux-profile-tab';
        button.dataset.mobileProfileTab=tab.key;
        button.setAttribute('role','tab');
        button.setAttribute('aria-selected','false');
        button.textContent=tab.label;
        button.onclick=()=>{
          const key=activateProfileTab(root,tabs,tab.key,{remember});
          onActivate?.(key);
          button.scrollIntoView({block:'nearest',inline:'nearest'});
          vibrate(6);
        };
        bar.appendChild(button);
      });
      bar.addEventListener('keydown',e=>{
        if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
        const buttons=qa('[data-mobile-profile-tab]',bar);
        const current=buttons.indexOf(document.activeElement);
        if(current<0)return;
        e.preventDefault();
        let next=current;
        if(e.key==='ArrowRight')next=(current+1)%buttons.length;
        if(e.key==='ArrowLeft')next=(current-1+buttons.length)%buttons.length;
        if(e.key==='Home')next=0;
        if(e.key==='End')next=buttons.length-1;
        buttons[next].click();
        buttons[next].focus({preventScroll:true});
      });
      // Logo depois do hero (e do botão "editar meu Canto",
      // quando ele existe): a barra fica fixa no topo ao rolar.
      const anchor=q('.mobile-ux-profile-edit',root)||hero;
      anchor?.insertAdjacentElement('afterend',bar);
    }
    // Resíduo do modelo antigo (seções colapsáveis): fora.
    qa('.mobile-ux-section-toggle',root).forEach(toggle=>toggle.remove());
    const key=activateProfileTab(root,tabs,root.dataset.mobileProfileActive||initial,{remember});
    onActivate?.(key);
    return bar;
  }

  // "Ouvindo agora" duplicado no hero: now-playing + badge da
  // trilha do Canto contam a mesma história duas vezes
  // (auditoria item 6). Com os dois presentes, o badge perde
  // o texto no mobile e sobra só o controle (parar de ouvir),
  // quando ele existe. Sozinho, o badge aparece inteiro.
  function syncProfileSound(root,nowSelector,cornerSelector){
    const now=q(nowSelector,root);
    const corner=q(cornerSelector,root);
    const hasNow=Boolean(now?.querySelector('.now-playing-status'));
    const hasCorner=Boolean(corner?.querySelector('.corner-music-badge'));
    setClass(root,'mobile-ux-sound-dup',hasNow&&hasCorner);
  }

  function syncOwnProfile(){
    if(!isMobile()||!document.body.classList.contains('avesso-own-corner'))return;
    const profile=q('.profile-control');
    const hero=profile&&q('.profile-control-hero',profile);
    if(!profile||!hero)return;
    let edit=q('.mobile-ux-profile-edit',profile);
    if(!edit){
      edit=document.createElement('button');
      edit.type='button';
      edit.className='mobile-ux-profile-edit';
      edit.innerHTML='<span aria-hidden="true">⚙</span><b>editar meu Canto</b><i aria-hidden="true">›</i>';
      hero.insertAdjacentElement('afterend',edit);
      edit.onclick=()=>{
        const open=profile.dataset.mobileProfileActive!=='ajustes';
        const key=activateProfileTab(profile,OWN_PROFILE_TABS,open?'ajustes':'canto',{
          remember:value=>{ownProfileTab=value;}
        });
        syncOwnProfileEditState(profile,key);
        vibrate(8);
        if(open)q('.mobile-ux-profile-tabs',profile)?.scrollIntoView({block:'start'});
      };
    }
    ensureProfileTabs(profile,hero,OWN_PROFILE_TABS,{
      label:'Seções do meu Canto',
      initial:ownProfileTab,
      remember:value=>{ownProfileTab=value;},
      onActivate:key=>syncOwnProfileEditState(profile,key)
    });
    syncProfileSound(profile,'#profile-hero-listening','#profile-hero-corner-music');
  }

  function syncOwnProfileEditState(profile,key){
    const open=key==='ajustes';
    setClass(document.body,'mobile-ux-profile-edit-open',open);
    const edit=q('.mobile-ux-profile-edit',profile);
    if(!edit)return;
    setClass(edit,'active',open);
    setAttrIfChanged(edit,'aria-expanded',String(open));
    const label=q('b',edit);
    const text=open?'fechar edição':'editar meu Canto';
    if(label&&label.textContent!==text)label.textContent=text;
    const chevron=q('i',edit);
    const glyph=open?'⌃':'›';
    if(chevron&&chevron.textContent!==glyph)chevron.textContent=glyph;
  }

  function syncPublicProfile(){
    if(!isMobile()||!document.body.classList.contains('avesso-public-corner'))return;
    const profile=q('.public-profile');
    const hero=profile&&q('.public-profile-hero',profile);
    if(!profile||!hero)return;
    ensureProfileTabs(profile,hero,PUBLIC_PROFILE_TABS,{
      label:'Seções deste Canto',
      initial:publicProfileTab,
      remember:value=>{publicProfileTab=value;}
    });
    syncProfileSound(profile,'#public-now-playing','#public-corner-music');
  }

  // Desktop (ou resize para desktop): painel nenhum pode ficar
  // escondido pelo estado mobile — hidden/aria saem, a barra
  // de abas some por CSS fora do max-width.
  function clearProfileTabsForDesktop(){
    qa('[data-mobile-profile-panel]').forEach(el=>{
      if(el.hidden)el.hidden=false;
      el.removeAttribute('aria-hidden');
    });
  }

  // Reformulação 2026-12-11 (PR A): stories deixam de colapsar.
  // A fileira de círculos ~64px com nome é a forma final no mobile
  // (mobile-ux.css); o cabeçalho duplicado — inclusive o botão
  // "＋ postar story", gêmeo do card "seu story" — some por CSS.
  // Sem classe de colapso, sem toque escondido para expandir.

  // Repaginação 2026-12-10 — anexos do composer atrás de um toque.
  // O composer aberto é um bottom sheet; com anexos + visibilidade +
  // contador sempre visíveis, o sheet ocupava 78dvh antes de digitar.
  // Padrão colapsado (só textarea + publicar); o toggle vive no
  // cabeçalho do sheet, ao lado do fechar.
  function syncComposerAttachments(){
    if(!isMobile())return;
    const composer=q('.mobile-ux-composer');
    const head=composer&&q('.mobile-ux-composer-head',composer);
    if(!composer||!head)return;
    if(!composer.dataset.attachmentsInit){
      composer.dataset.attachmentsInit='1';
      composer.classList.add('mobile-ux-attachments-collapsed');
    }
    if(q('.mobile-ux-composer-attachments-toggle',head))return;
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.className='mobile-ux-composer-attachments-toggle';
    toggle.textContent='＋ anexos';
    toggle.onclick=()=>{
      const collapsed=composer.classList.toggle('mobile-ux-attachments-collapsed');
      toggle.textContent=collapsed?'＋ anexos':'－ anexos';
      vibrate(6);
    };
    q('button[aria-label="Fechar"]',head)?.before(toggle);
  }

  function ensurePullIndicator(){
    let indicator=q('#mobile-ux-pull');
    if(indicator)return indicator;
    indicator=document.createElement('div');
    indicator.id='mobile-ux-pull';
    indicator.className='mobile-ux-pull';
    indicator.textContent='↓ puxe para atualizar';
    document.body.appendChild(indicator);
    return indicator;
  }

  function bindPullToRefresh(){
    document.addEventListener('touchstart',e=>{
      if(!isMobile()||!onFeed()||window.scrollY>2)return;
      if(e.target.closest('button,a,input,textarea,select,.stories-strip,.reaction-shell,.dm-floating-window,dialog,.mobile-ux-composer'))return;
      pullStart=e.touches?.[0]?.clientY??null;
    },{passive:true});

    document.addEventListener('touchmove',e=>{
      if(pullStart==null)return;
      const y=e.touches?.[0]?.clientY??pullStart;
      const delta=y-pullStart;
      const indicator=ensurePullIndicator();
      indicator.classList.toggle('visible',delta>22);
      indicator.classList.toggle('ready',delta>78);
      indicator.textContent=delta>78?'↻ solte para atualizar':'↓ puxe para atualizar';
    },{passive:true});

    document.addEventListener('touchend',e=>{
      if(pullStart==null)return;
      const y=e.changedTouches?.[0]?.clientY??pullStart;
      const delta=y-pullStart;
      pullStart=null;
      const indicator=ensurePullIndicator();
      indicator.classList.remove('visible','ready');
      if(delta>78&&window.scrollY<4){
        vibrate([8,25,8]);
        q('#refresh-feed')?.click();
      }
    },{passive:true});
  }

  function bindPrimarySwipe(){
    document.addEventListener('pointerdown',e=>{
      if(!isMobile()||e.pointerType==='mouse'||!e.target.closest('#app-view'))return;
      if(e.target.closest('button,a,input,textarea,select,dialog,.dm-floating-window,.stories-strip,.profile-story-list,.plaza-chat-room,.reaction-shell,.post-image,.mobile-ux-composer,.mobile-ux-profile-tabs,.mobile-ux-notification-filters'))return;
      swipeStart={x:e.clientX,y:e.clientY,time:Date.now()};
    },{passive:true});

    document.addEventListener('pointerup',e=>{
      if(!swipeStart||!isMobile())return;
      const start=swipeStart;swipeStart=null;
      const dx=e.clientX-start.x;
      const dy=e.clientY-start.y;
      const elapsed=Date.now()-start.time;
      if(elapsed>650||Math.abs(dx)<96||Math.abs(dy)>64||Math.abs(dx)<Math.abs(dy)*1.45)return;
      const active=qa('.avesso-mobile-nav [data-app-tab].active').find(b=>PRIMARY.includes(b.dataset.appTab));
      if(!active)return;
      const index=PRIMARY.indexOf(active.dataset.appTab);
      const next=dx<0?index+1:index-1;
      if(next<0||next>=PRIMARY.length)return;
      vibrate(7);
      q('[data-app-tab="'+PRIMARY[next]+'"]')?.click();
    },{passive:true});
  }

  function bindInfiniteFeed(){
    if(!isMobile())return;
    const button=q('#feed-load-more');
    if(!button){
      feedMoreObserver?.disconnect();
      observedLoadMore=null;
      return;
    }
    if(observedLoadMore===button)return;
    feedMoreObserver?.disconnect();
    observedLoadMore=button;
    feedMoreObserver=new IntersectionObserver(entries=>{
      const entry=entries[0];
      if(entry?.isIntersecting&&!button.disabled)button.click();
    },{root:null,rootMargin:'420px 0px 420px 0px',threshold:0.01});
    feedMoreObserver.observe(button);
  }

  function bindChatProgressiveHistory(){
    const log=q('#dm-log');
    if(!log||log.dataset.progressiveHistoryBound)return;
    log.dataset.progressiveHistoryBound='1';
    log.addEventListener('scroll',()=>{
      if(log.scrollTop<90){
        const old=q('#dm-load-older',log);
        if(old&&!old.disabled)old.click();
      }
    },{passive:true});
  }

  function syncFeedLoading(){
    if(!isMobile())return;
    const status=q('#feed-status');
    const list=q('#feed-list');
    const loading=onFeed()&&status&&!status.classList.contains('hidden')&&/carregando|conectando/i.test(status.textContent||'')&&!list?.children?.length;
    if(document.body.classList.contains('mobile-ux-feed-loading')!==Boolean(loading))document.body.classList.toggle('mobile-ux-feed-loading',Boolean(loading));
    // Watchdog: skeleton nunca fica permanente. Se o loading passar de
    // 8s, os blocos somem e o status vira aviso (o app.js também tem
    // timeout/fallback próprios; isto é a última linha de defesa).
    if(loading&&!feedLoadingSince){
      feedLoadingSince=Date.now();
      clearTimeout(feedLoadingWatchdog);
      feedLoadingWatchdog=setTimeout(()=>{
        feedLoadingSince=0;
        document.body.classList.remove('mobile-ux-feed-loading');
        const st=q('#feed-status'),ls=q('#feed-list');
        if(st&&!st.classList.contains('hidden')&&/carregando|conectando/i.test(st.textContent||'')&&!ls?.children?.length)
          st.innerHTML='o feed demorou demais. <button type="button" data-feed-mobile-retry>tentar de novo</button>';
          st.querySelector('[data-feed-mobile-retry]')?.addEventListener('click',()=>q('#refresh-feed')?.click());
      },8000);
    }else if(!loading){
      feedLoadingSince=0;
      clearTimeout(feedLoadingWatchdog);
    }
  }

  function applyHashRoute(){
    if(!isMobile())return;
    const hash=String(location.hash||'');
    const raw=hash.replace(/^#/,'');
    const exact=raw.match(/^(post|story|photo|chat|profile)\/([^/?#]+)/i);
    if(exact){
      const type=exact[1].toLowerCase();
      const id=decodeURIComponent(exact[2]);
      let attempts=0;
      const timer=setInterval(()=>{
        attempts++;
        const app=q('#app-view');
        const ready=app&&!app.classList.contains('hidden')&&q('#nav-handle')?.textContent&&!q('#nav-handle').textContent.includes('...');
        if(ready){
          clearInterval(timer);
          const normalized=type==='profile'?'profile':type;
          window.dispatchEvent(new CustomEvent('avesso:open-target',{detail:{target:{type:normalized,id}}}));
        }else if(attempts>35)clearInterval(timer);
      },120);
      return;
    }
    const map={
      '#para-cuidar':'feed','#feed':'feed',
      '#praca':'plaza','#praca-central':'plaza',
      '#radio':'radio','#radio-avesso':'radio',
      '#amigos':'messages','#mensagens':'messages',
      '#seu-canto':'profile','#canto':'profile'
    };
    const tab=map[hash.toLowerCase()];if(!tab)return;
    let tries=0;
    const timer=setInterval(()=>{
      tries++;
      const app=q('#app-view');
      const button=q('[data-app-tab="'+tab+'"]');
      if(button&&app&&!app.classList.contains('hidden')){
        clearInterval(timer);
        if(!button.classList.contains('active'))button.click();
      }else if(tries>30)clearInterval(timer);
    },120);
  }

  function syncAll(){
    if(!isMobile()){
      closeComposer();
      closeNotificationCenter();
      clearProfileTabsForDesktop();
      setClass(document.body,'mobile-ux-profile-edit-open',false);
      setClass(document.body,'mobile-ux-feed-loading',false);
      return;
    }
    loadNotifications();
    enhanceMoreSheet();
    ensureMobileTopbar();
    ensureComposerLauncher();
    syncComposerAttachments();
    bindComposerDraft();
    syncLauncherAvatar();
    syncComposerVisibility();
    syncOwnProfile();
    syncPublicProfile();
    syncFeedLoading();
    bindInfiniteFeed();
    bindChatProgressiveHistory();
  }

  function scheduleSync(mutations){
    // Mutacoes so dentro de listas de alto giro (feed/chat/toast/player)
    // nao precisam do syncAll completo: basta o estado de loading.
    if(Array.isArray(mutations)&&mutations.length&&mutations.every(m=>{
      const t=m.target?.nodeType===1?m.target:m.target?.parentElement;
      return t?.closest?.('#feed-list,#dm-log,#plaza-log,.plaza-log,#toast,#trilha-player,.trilha-player');
    })){syncFeedLoading();return;}
    if(syncQueued)return;
    syncQueued=true;
    // Teto de frequência: syncAll no máximo a cada 300ms. Sem isto,
    // qualquer mutação frequente (presença, player, toast) virava
    // syncAll por frame e estrangulava timers/rede no aparelho.
    const wait=Math.max(0,300-(Date.now()-(scheduleSync.lastRun||0)));
    setTimeout(()=>{syncQueued=false;scheduleSync.lastRun=Date.now();syncAll();},wait);
  }
  function installObservers(){
    const childObserver=new MutationObserver(scheduleSync);
    childObserver.observe(document.body,{subtree:true,childList:true});

    const layoutObserver=new MutationObserver(scheduleSync);
    layoutObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
    const appView=q('#app-view');
    if(appView)layoutObserver.observe(appView,{attributes:true,attributeFilter:['class']});

    const handle=q('#nav-handle');
    if(handle)new MutationObserver(()=>loadNotifications()).observe(handle,{childList:true,characterData:true,subtree:true});

    const status=q('#feed-status');
    if(status)new MutationObserver(syncFeedLoading).observe(status,{childList:true,characterData:true,attributes:true,attributeFilter:['class']});
  }

  function boot(){
    try{
      bindPullToRefresh();
      bindPrimarySwipe();
      installObservers();
      syncAll();

      document.addEventListener('click',e=>{
        const interactive=e.target.closest('.avesso-mobile-nav button,.reaction-trigger,.post-actions button,.compact-friend,.mobile-more-item');
        if(interactive&&isMobile())vibrate(6);
      },{passive:true});

      window.addEventListener('avesso:notification',e=>rememberNotification(e.detail||{}));
      window.addEventListener('avesso:notification-permission',enhanceMoreSheet);

      navigator.serviceWorker?.addEventListener?.('message',e=>{
        if(e.data?.type==='AVESSO_PUSH_WHILE_VISIBLE'&&e.data.payload)rememberNotification(e.data.payload);
      });

      window.addEventListener('beforeinstallprompt',e=>{
        e.preventDefault();
        installPrompt=e;
        enhanceMoreSheet();
      });
      window.addEventListener('appinstalled',()=>{
        installPrompt=null;
        syncInstallButton();
      });
      window.matchMedia?.(MQ).addEventListener?.('change',syncAll);
      window.addEventListener('online',syncNetworkIndicator);
      window.addEventListener('offline',syncNetworkIndicator);
      syncNetworkIndicator();
      window.addEventListener('hashchange',applyHashRoute);
      setTimeout(applyHashRoute,350);
    }catch(error){
      console.error('AVESSO mobile UX layer disabled safely:',error);
    }
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();