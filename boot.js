// Boot síncrono do AVESSO (tema + anti-flash de sessão).
// Era inline no index.html; virou arquivo externo para a CSP poder usar
// script-src sem 'unsafe-inline' nem hash frágil (hash quebraria a cada
// edição). Continua bloqueante no <head>, na mesma posicao de antes:
// roda antes da primeira pintura, sem flash de tema nem de landing.
    // Temas verde/roxo/neon: aplica a escolha salva antes do primeiro
    // quadro, para o tema certo pintar sem flash. Padrão: verde.
    (function(){
      var theme='verde';
      try{theme=window.localStorage.getItem('avesso-theme')||'verde';}catch(e){}
      var sheets={
        roxo:['poster-rockstar.css?v=20261003-rockstar1','poster-rockstar'],
        neon:['tema-neon.css?v=20261213-neon4','tema-neon']
      };
      var sheet=sheets[theme];
      if(!sheet)return;
      var link=document.createElement('link');
      link.rel='stylesheet';
      link.href=sheet[0];
      link.setAttribute('data-avesso-ui',sheet[1]);
      document.head.appendChild(link);
      document.documentElement.dataset.avessoTheme=sheet[1];
    })();
    // Anti-flash de boot: se existe sessão salva, a primeira pintura não
    // mostra a tela inicial — o app confirma a sessão e roda o efeito de
    // login. Sem isso, todo reload logado pisca a landing antes do
    // "SINTONIZANDO O AVESSO…", porque o HTML estático nasce com a
    // marketing-view visível e o app.js (módulo via CDN) só decide
    // depois. Presença de token (access ou refresh) é só um palpite:
    // sessão inválida volta para a landing quando o app sobe (leaveApp
    // remove este estilo). Se o app.js nunca subir, o temporizador
    // remove o estilo sozinho em 10s para a página não ficar escura.
    (function(){
      var KEY='sb-uibhdikfgjnzljhuflxx-auth-token';
      var has=false;
      try{
        var s=JSON.parse(window.localStorage.getItem(KEY)||'null');
        has=!!(s&&(s.access_token||s.refresh_token));
      }catch(e){has=false;}
      if(!has)return;
      var st=document.createElement('style');
      st.id='avesso-boot-session';
      st.textContent='#marketing-view,.site-header,.site-footer{display:none!important}';
      document.head.appendChild(st);
      setTimeout(function(){
        if(!document.documentElement.dataset.avessoBoot){
          document.querySelector('#avesso-boot-session')?.remove();
        }
      },10000);
    })();

    // Watchdog do splash, independente do app.js: o overlay
    // "SINTONIZANDO O AVESSO…" some em até ~3s garantido. A animação
    // CSS roda no compositor mesmo com a thread principal saturada
    // (loop antigo nas abas abertas estrangulava o setTimeout de
    // remoção); o intervalo remove o nó do DOM e o toque dispensa.
    (function(){
      var st=document.createElement('style');
      st.id='avesso-splash-watchdog';
      st.textContent='@keyframes avessoSplashKill{to{opacity:0;visibility:hidden}}'
        +'#avesso-login-glitch{animation:avessoSplashKill .01s linear 3s forwards}';
      document.head.appendChild(st);
      var born=0;
      setInterval(function(){
        var o=document.querySelector('#avesso-login-glitch');
        if(!o){born=0;return;}
        if(!born)born=Date.now();
        if(Date.now()-born>=3000)o.remove();
      },250);
      document.addEventListener('pointerdown',function(){
        document.querySelector('#avesso-login-glitch')?.remove();
      },true);
    })();

    // SW novo assumiu (cache velho purgado): recarrega uma única vez
    // para a aba presa sair do JS antigo. Guarda em sessionStorage
    // impede loop de reload.
    (function(){
      if(!('serviceWorker' in navigator))return;
      var KEY='avesso-sw-reloaded-20261213-cache1';
      navigator.serviceWorker.addEventListener('controllerchange',function(){
        try{
          if(sessionStorage.getItem(KEY))return;
          sessionStorage.setItem(KEY,'1');
        }catch(e){}
        window.location.reload();
      });
      if(navigator.serviceWorker.getRegistration){
        navigator.serviceWorker.getRegistration().then(function(r){if(r)r.update();}).catch(function(){});
      }
    })();


// Boot leve (2026-12-13): folhas pesadas (praca-viva.css 1,3MB com artes
// embutidas, sprite de avessícones 253KB) e módulos não-críticos
// (desktop-ux no mobile, rádio, player da trilha, arrasto) NÃO bloqueiam
// mais a primeira pintura nem o feed. Carregam em idle, depois do feed
// renderizar ou no máximo em ~2,5s — funcionalidade adiada, não removida.
(function(){
  var done=false;
  function loadDeferred(){
    if(done)return;done=true;
    document.querySelectorAll('link[data-defer-css]').forEach(function(link){
      link.rel='stylesheet';
    });
    var mobile=window.matchMedia&&window.matchMedia('(max-width:820px)').matches;
    var scripts=[].slice.call(document.querySelectorAll('script[data-defer-src]'));
    (function next(){
      var el=scripts.shift();if(!el)return;
      var src=el.getAttribute('data-defer-src');
      if(mobile&&src.indexOf('desktop-ux.js')===0)return next();
      var s=document.createElement('script');s.src=src;
      s.onload=next;s.onerror=next;
      document.body.appendChild(s);
    })();
  }
  function schedule(){
    if(window.requestIdleCallback)requestIdleCallback(loadDeferred,{timeout:2500});
    else setTimeout(loadDeferred,1200);
  }
  if(document.readyState==='complete')schedule();
  else window.addEventListener('load',schedule,{once:true});
  // Se o usuário for direto para a Praça/habitantes, carrega já.
  document.addEventListener('click',function(e){
    if(e.target.closest&&e.target.closest('[data-app-tab="plaza"],[data-app-tab="characters"]'))loadDeferred();
  },true);
  // Watchdog do feed, independente do app.js: status preso em
  // conectando/carregando sem posts por 9s vira erro com retry visível.
  var since=0;
  setInterval(function(){
    var st=document.querySelector('#feed-status');
    var list=document.querySelector('#feed-list');
    var app=document.querySelector('#app-view');
    var stuck=st&&app&&!app.classList.contains('hidden')&&!st.classList.contains('hidden')
      &&/conectando|carregando/i.test(st.textContent||'')&&!(list&&list.children.length);
    if(!stuck){since=0;return;}
    if(!since)since=Date.now();
    if(Date.now()-since>=9000){
      since=0;
      st.innerHTML='o feed demorou demais. <button type="button" data-feed-boot-retry>tentar de novo</button>';
      var btn=st.querySelector('[data-feed-boot-retry]');
      if(btn)btn.addEventListener('click',function(){location.reload();});
    }
  },1000);
})();

// Diagnóstico visível (2026-12-13): junto ao carimbo de build, mostra
// nº de long tasks (>50ms), a pior delas e o último toque. O próximo
// print do aparelho diz onde trava, sem chute.
(function(){
  var lt=0,worst=0,last='-',dirty=true;
  try{
    new PerformanceObserver(function(list){
      list.getEntries().forEach(function(e){lt++;if(e.duration>worst)worst=Math.round(e.duration);});
      dirty=true;
    }).observe({entryTypes:['longtask']});
  }catch(e){}
  document.addEventListener('pointerdown',function(e){
    var t=e.target;
    var el=t&&t.closest?t.closest('button,a,[data-app-tab],input,textarea'):null;
    last=el?((el.dataset&&el.dataset.appTab)||el.id||(el.textContent||'').trim().slice(0,18)||el.tagName):(t&&t.tagName)||'?';
    dirty=true;
  },{passive:true,capture:true});
  setInterval(function(){
    if(!dirty)return;dirty=false;
    var stamp=document.querySelector('#avesso-build-stamp');
    var txt='build 20261213-pintura1 · lt '+lt+' pior '+worst+'ms · toque: '+last;
    if(stamp&&stamp.textContent!==txt)stamp.textContent=txt;
  },700);
})();
