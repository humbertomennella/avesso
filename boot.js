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
