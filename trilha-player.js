/* AVESSO Trilha Player 2026-12-11
   A trilha própria do mundo (assets/trilha/, repertório do
   PLANO-TRILHA-AVESSO.md) tocando de fundo para quem está logado.

   Direção do Humberto (11/12/2026): começa a tocar assim que logar
   (mobile e PC), ordem aleatória e loop contínuo, SEM avançar/voltar.
   Só pausar/retomar + volume, dentro do mini player. Quem pausou não
   é forçado no próximo login (preferência em localStorage); o padrão
   ligado vale para quem nunca desligou. Volume baixo padrão e o
   volume escolhido também persiste.

   Como se acopla (mesmo padrão do mobile.js): observa a classe
   .hidden do #app-view — enterApp() remove, leaveApp() recoloca.
   O player só entra no DOM logado; ao sair, para, limpa os src
   (corta download) e sai do DOM. Nada de player na landing.

   Autoplay: o clique de entrar/criar conta "arma" o elemento de
   áudio ainda mudo (play+pause dentro do gesto), então quando o
   enterApp chega o play() de verdade é liberado pelo navegador.
   Em reload com sessão restaurada não há gesto: se o play() for
   bloqueado, o estado vira "armado" e o primeiro toque/clique/tecla
   inicia, sem banner nem pedido. Se a preferência estiver desligada,
   nada disso acontece e nenhum MP3 é baixado.

   Leve: dois elementos <audio> alternando — o atual toca, o outro
   só pré-carrega a PRÓXIMA faixa. Nunca os ~30 MB de uma vez. */
(() => {
  'use strict';

  const VERSION = '20261211-trilha1';
  const PREF_KEY = 'avesso-trilha-pref-v1';
  const DEFAULT_VOLUME = 0.35;
  const MOBILE_MQ = '(max-width: 820px)';

  // Nomes de exibição = nomes do mundo (PLANO-TRILHA-AVESSO.md §2).
  const TRACKS = [
    { file: 'assets/trilha/01-avesso-sys-tema.mp3', name: 'avesso.sys // tema' },
    { file: 'assets/trilha/02-praca-central.mp3', name: 'praça central, 3h da manhã' },
    { file: 'assets/trilha/03-beco-404.mp3', name: 'beco 404 // sinal perdido' },
    { file: 'assets/trilha/04-oficina-do-algo.mp3', name: 'oficina do algo (loop de redenção)' },
    { file: 'assets/trilha/05-torre.mp3', name: 'torre // plano premium de silêncio' },
    { file: 'assets/trilha/06-arquivo-morto.mp3', name: 'arquivo morto (aquele que lê tudo)' },
    { file: 'assets/trilha/07-alem.mp3', name: 'além // estação que não existe' },
  ];

  const q = (s, r = document) => r.querySelector(s);

  function loadPref() {
    try {
      const raw = JSON.parse(window.localStorage.getItem(PREF_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        const volume = Number(raw.volume);
        return {
          enabled: raw.enabled !== false,
          volume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : DEFAULT_VOLUME,
        };
      }
    } catch { /* localStorage indisponível: padrão ligado, volume baixo */ }
    return { enabled: true, volume: DEFAULT_VOLUME };
  }

  const pref = loadPref();

  function savePref() {
    try { window.localStorage.setItem(PREF_KEY, JSON.stringify(pref)); } catch { /* sem persistência, sem drama */ }
  }

  // --- estado ------------------------------------------------------------
  let active = false;        // logado (#app-view visível)
  let playing = false;       // play() resolvido e tocando
  let armed = false;         // ligado, mas autoplay bloqueado: espera gesto
  let primed = false;        // elemento já tocou dentro de um gesto (login)
  let order = [];            // índices embaralhados; cresce a cada volta
  let pos = 0;               // posição atual dentro de order
  let slots = null;          // [audioA, audioB] alternando atual/próxima
  let curSlot = 0;
  let errorStreak = 0;
  let collapsed = false;
  let lastScrollY = 0;
  let scrollAccum = 0;

  let root = null;
  let toggleBtn = null;
  let nameEl = null;
  let volumeInput = null;

  const isMobile = () => window.matchMedia?.(MOBILE_MQ).matches;

  function shuffledIndices() {
    const idx = TRACKS.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
  }

  // Garante order até o índice i, reembaralhando a cada volta completa
  // sem repetir a última faixa da volta anterior como primeira da nova.
  function ensureOrder(i) {
    while (order.length <= i) {
      const next = shuffledIndices();
      if (order.length && next[0] === order[order.length - 1]) {
        const swapWith = 1 + Math.floor(Math.random() * (next.length - 1));
        [next[0], next[swapWith]] = [next[swapWith], next[0]];
      }
      order.push(...next);
    }
    // Não deixa a fila crescer para sempre numa sessão longa.
    if (pos > 70) { order = order.slice(pos); pos = 0; }
  }

  function trackAt(i) {
    ensureOrder(i);
    return TRACKS[order[i]];
  }

  function ensureSlots() {
    if (slots) return slots;
    slots = [0, 1].map(() => {
      const audio = document.createElement('audio');
      audio.className = 'trilha-audio';
      audio.preload = 'auto';
      audio.setAttribute('aria-hidden', 'true');
      audio.addEventListener('ended', () => {
        if (audio === slots[curSlot] && active && pref.enabled) advance();
      });
      audio.addEventListener('canplay', () => { errorStreak = 0; });
      audio.addEventListener('error', () => {
        if (audio !== slots[curSlot] || !active || !pref.enabled) return;
        // Faixa quebrada não trava o mundo: pula. Se todas quebrarem,
        // para quieto (sem desligar a preferência — pode ser a rede).
        errorStreak++;
        if (errorStreak >= TRACKS.length) {
          playing = false;
          armed = false;
          syncUi();
          return;
        }
        advance();
      });
      return audio;
    });
    return slots;
  }

  const curAudio = () => ensureSlots()[curSlot];
  const nextAudio = () => ensureSlots()[1 - curSlot];

  function applyVolume() {
    if (!slots) return;
    slots.forEach((audio) => { try { audio.volume = pref.volume; } catch { /* iOS ignora */ } });
  }

  function setSlotTrack(audio, track) {
    const src = new URL(track.file, window.location.href).href;
    if (audio.dataset.trackFile !== track.file) {
      audio.dataset.trackFile = track.file;
      audio.src = src;
      // WebKit só busca o preload quando load() é chamado após a
      // troca de src; sem isso a próxima faixa não pré-carrega lá.
      try { audio.load(); } catch { /* preload é best-effort */ }
    }
  }

  function preloadNext() {
    // Só a próxima faixa. Nada de baixar o repertório inteiro.
    setSlotTrack(nextAudio(), trackAt(pos + 1));
  }

  function stateName() {
    if (!pref.enabled) return 'pausado';
    if (playing) return 'tocando';
    if (armed) return 'armado';
    return 'pausado';
  }

  function syncUi() {
    if (!root) return;
    const track = trackAt(pos);
    const state = stateName();
    root.dataset.state = state;
    root.dataset.track = track.file.split('/').pop();
    root.dataset.collapsed = collapsed ? 'true' : 'false';
    root.classList.toggle('is-collapsed', collapsed);
    if (nameEl) {
      nameEl.textContent = track.name;
      nameEl.title = track.name;
    }
    if (toggleBtn) {
      const on = pref.enabled;
      // aria-pressed = trilha ligada (tocando ou armada para o gesto).
      toggleBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      toggleBtn.setAttribute('aria-label', on ? 'Pausar a trilha do AVESSO' : 'Retomar a trilha do AVESSO');
      toggleBtn.title = on ? 'Pausar a trilha' : 'Retomar a trilha';
    }
    if (slots) {
      slots.forEach((audio, i) => { audio.dataset.current = i === curSlot ? 'true' : 'false'; });
    }
    syncMediaSession(track);
  }

  function syncMediaSession(track) {
    try {
      if (!('mediaSession' in navigator)) return;
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: track.name,
        artist: 'AVESSO.SYS',
        album: 'trilha // avesso.sys',
      });
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => { if (!pref.enabled) toggle(); });
      navigator.mediaSession.setActionHandler('pause', () => { if (pref.enabled) toggle(); });
      // Sem avançar/voltar, nem na tela de bloqueio.
      navigator.mediaSession.setActionHandler('nexttrack', null);
      navigator.mediaSession.setActionHandler('previoustrack', null);
    } catch { /* Media Session é enfeite, não requisito */ }
  }

  // --- gesto de desbloqueio ---------------------------------------------
  function onFirstGesture(event) {
    if (!active || !pref.enabled || playing) return;
    // Toque no próprio player é comando (pausar/volume), não desbloqueio.
    if (root && event.target instanceof Node && root.contains(event.target)) return;
    startPlayback();
  }

  function armGesture() {
    armed = true;
    document.addEventListener('pointerdown', onFirstGesture, true);
    document.addEventListener('keydown', onFirstGesture, true);
    syncUi();
  }

  function disarmGesture() {
    armed = false;
    document.removeEventListener('pointerdown', onFirstGesture, true);
    document.removeEventListener('keydown', onFirstGesture, true);
  }

  function startPlayback() {
    if (!active || !pref.enabled) return;
    const audio = curAudio();
    setSlotTrack(audio, trackAt(pos));
    audio.muted = false;
    applyVolume();
    const attempt = audio.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => {
        if (!active || !pref.enabled) { audio.pause(); return; }
        playing = true;
        disarmGesture();
        preloadNext();
        syncUi();
      }).catch((error) => {
        playing = false;
        if (!active || !pref.enabled) { syncUi(); return; }
        // Autoplay bloqueado (reload sem gesto): arma o primeiro
        // toque/clique/tecla, transparente. AbortError é só um
        // pause() cruzando o play() — não arma nada.
        if (error && error.name !== 'AbortError') armGesture();
        else syncUi();
      });
    } else {
      playing = true;
      disarmGesture();
      preloadNext();
      syncUi();
    }
  }

  function advance() {
    pos++;
    const finished = curAudio();
    curSlot = 1 - curSlot;
    finished.pause();
    // O slot que acabou vira o pré-carregador da faixa seguinte.
    setSlotTrack(finished, trackAt(pos + 1));
    playing = false;
    syncUi();
    startPlayback();
  }

  function toggle() {
    if (pref.enabled) {
      pref.enabled = false;
      savePref();
      playing = false;
      disarmGesture();
      if (slots) slots.forEach((audio) => audio.pause());
      syncUi();
      return;
    }
    pref.enabled = true;
    savePref();
    // O clique/toque no botão é o gesto: play direto, sem armar.
    startPlayback();
    syncUi();
  }

  // Clique de entrar/criar conta: toca mudo e pausa dentro do gesto
  // para o navegador liberar o elemento. Se o login falhar, nada
  // audível aconteceu; se der certo, o enterApp retoma do zero.
  function primeFromLoginGesture() {
    if (primed || active || !pref.enabled) return;
    const audio = curAudio();
    setSlotTrack(audio, trackAt(pos));
    audio.muted = true;
    applyVolume();
    const attempt = audio.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => {
        primed = true;
        if (!active || !pref.enabled) {
          audio.pause();
          try { audio.currentTime = 0; } catch { /* sem metadata ainda */ }
          audio.muted = false;
        } else {
          // O enterApp chegou antes do prime resolver: já está tocando.
          audio.muted = false;
          playing = true;
          preloadNext();
          syncUi();
        }
      }).catch(() => {
        audio.muted = false;
        primed = false;
      });
    }
  }

  // --- DOM ---------------------------------------------------------------
  function buildPlayer() {
    if (root) return root;
    root = document.createElement('section');
    root.id = 'avesso-trilha-player';
    root.className = 'trilha-player';
    root.setAttribute('aria-label', 'Trilha do AVESSO');
    root.innerHTML = [
      '<button type="button" class="trilha-toggle" aria-pressed="false">',
      '  <svg class="trilha-icon-pause" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="3" y="2.5" width="3.4" height="11" rx="1"></rect><rect x="9.6" y="2.5" width="3.4" height="11" rx="1"></rect></svg>',
      '  <svg class="trilha-icon-play" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4.5 2.8v10.4c0 .8.9 1.3 1.6.9l8-5.2c.6-.4.6-1.4 0-1.8l-8-5.2c-.7-.4-1.6.1-1.6.9z"></path></svg>',
      '</button>',
      '<span class="trilha-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>',
      '<span class="trilha-meta">',
      '  <span class="trilha-kicker">TRILHA // AVESSO.SYS • ALEATÓRIO • LOOP</span>',
      '  <span class="trilha-name"></span>',
      '</span>',
      '<span class="trilha-volume">',
      '  <svg class="trilha-volume-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 6v4h2.6L9 13.4V2.6L4.6 6H2z"></path><path class="trilha-volume-wave" d="M10.6 5.4a3.6 3.6 0 0 1 0 5.2M12.4 3.8a6 6 0 0 1 0 8.4" fill="none" stroke-width="1.4" stroke-linecap="round"></path></svg>',
      '  <input type="range" class="trilha-volume-input" min="0" max="100" step="1" aria-label="Volume da trilha do AVESSO">',
      '</span>',
    ].join('');
    toggleBtn = q('.trilha-toggle', root);
    nameEl = q('.trilha-name', root);
    volumeInput = q('.trilha-volume-input', root);
    volumeInput.value = String(Math.round(pref.volume * 100));
    toggleBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggle();
    });
    volumeInput.addEventListener('input', () => {
      pref.volume = Math.min(1, Math.max(0, Number(volumeInput.value) / 100));
      savePref();
      applyVolume();
    });
    volumeInput.addEventListener('click', (event) => event.stopPropagation());
    // Recolhido no mobile: tocar na pílula (fora do botão) reabre.
    root.addEventListener('click', () => {
      if (collapsed) { collapsed = false; scrollAccum = 0; syncUi(); }
    });
    ensureSlots().forEach((audio) => root.appendChild(audio));
    return root;
  }

  function enter() {
    if (active) return;
    active = true;
    collapsed = false;
    scrollAccum = 0;
    lastScrollY = window.scrollY || 0;
    document.body.appendChild(buildPlayer());
    document.body.classList.add('avesso-trilha-on');
    ensureSlots().forEach((audio) => { if (audio.parentNode !== root) root.appendChild(audio); });
    syncUi();
    if (pref.enabled) startPlayback();
  }

  function leave() {
    if (!active) return;
    active = false;
    playing = false;
    disarmGesture();
    if (slots) {
      slots.forEach((audio) => {
        audio.pause();
        audio.removeAttribute('src');
        delete audio.dataset.trackFile;
        try { audio.load(); } catch { /* cortar download é best-effort */ }
      });
    }
    order = [];
    pos = 0;
    curSlot = 0;
    errorStreak = 0;
    collapsed = false;
    document.body.classList.remove('avesso-trilha-on');
    root?.remove();
    try {
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
    } catch { /* idem */ }
  }

  function syncAppVisibility() {
    const app = q('#app-view');
    if (!app) return;
    if (app.classList.contains('hidden')) leave();
    else enter();
  }

  // --- recolher ao rolar (mobile) ---------------------------------------
  function onScroll() {
    if (!active || !isMobile()) return;
    const y = window.scrollY || 0;
    const dy = y - lastScrollY;
    lastScrollY = y;
    if ((dy > 0 && scrollAccum < 0) || (dy < 0 && scrollAccum > 0)) scrollAccum = 0;
    scrollAccum += dy;
    if (!collapsed && scrollAccum > 60 && y > 120) {
      collapsed = true;
      scrollAccum = 0;
      syncUi();
    } else if (collapsed && scrollAccum < -40) {
      collapsed = false;
      scrollAccum = 0;
      syncUi();
    }
  }

  function boot() {
    document.documentElement.dataset.avessoTrilha = VERSION;
    const app = q('#app-view');
    if (app) {
      new MutationObserver(syncAppVisibility)
        .observe(app, { attributes: true, attributeFilter: ['class'] });
    }
    // Gesto do login: clique no botão e submit (Enter no formulário).
    document.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('#auth-submit')) {
        primeFromLoginGesture();
      }
    }, true);
    document.addEventListener('submit', (event) => {
      if (event.target instanceof Element && event.target.id === 'auth-form') {
        primeFromLoginGesture();
      }
    }, true);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', () => {
      if (!isMobile() && collapsed) { collapsed = false; syncUi(); }
    }, { passive: true });
    syncAppVisibility();
  }

  // Superfície de teste/diagnóstico, no padrão __avesso* do site.
  window.__avessoTrilha = {
    version: VERSION,
    state: () => stateName(),
    order: () => { ensureOrder(pos + TRACKS.length); return order.map((i) => TRACKS[i].file.split('/').pop()); },
    pos: () => pos,
    pref: () => ({ ...pref }),
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
