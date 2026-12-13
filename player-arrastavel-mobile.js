/* AVESSO Player arrastável (mobile) — 12 dez 2026, pedido 22:22.
   Humberto pode mudar o mini player de posição para onde achar
   melhor, em qualquer lugar da tela. Arrastar pela alça (⠿), pelo
   nome da faixa ou pelo equalizador; pause e volume nunca disparam
   com o arrasto. A posição fica lembrada (localStorage) entre
   telas e recarregamentos, com encaixe suave na borda mais perto.
   Toque duplo na alça devolve o player ao lugar padrão.
   Convive com minimizar na Praça e recolher ao rolar: a posição
   escolhida manda, o tamanho continua mudando como antes.
   Só mobile (<=820px); desktop intacto. */
(() => {
  'use strict';
  const MQ = '(max-width: 820px)';
  const KEY = 'avesso-player-pos';
  const MARGIN = 8;
  let drag = null;
  let suppressClickUntil = 0;

  const player = () => document.querySelector('.trilha-player');
  const mobile = () => window.matchMedia(MQ).matches;

  // Altura real da nav inferior (medida, não chutada): o player
  // nunca desce para trás dela, nem arrastado nem restaurado.
  function navReserve() {
    const nav = document.querySelector('.avesso-mobile-nav');
    if (!nav || nav.classList.contains('mobile-nav-suppressed')) return 0;
    const r = nav.getBoundingClientRect();
    return r.height > 0 && r.bottom > window.innerHeight - 4 ? Math.ceil(r.height) : 0;
  }
  function maxTop(height) {
    return Math.max(MARGIN, window.innerHeight - height - MARGIN - navReserve());
  }

  function loadPos() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const pos = JSON.parse(raw);
      if (typeof pos.top !== 'number' || (pos.side !== 'left' && pos.side !== 'right')) return null;
      return pos;
    } catch { return null; }
  }

  function savePos(pos) {
    try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch { /* sem drama */ }
  }

  function clearPos() {
    try { localStorage.removeItem(KEY); } catch { /* idem */ }
    const p = player();
    if (!p) return;
    p.classList.remove('has-user-pos');
    ['left', 'right', 'top', 'bottom', 'width'].forEach((prop) => p.style.removeProperty(prop));
  }

  // Aplica a posição lembrada: encaixado numa borda lateral, na
  // altura escolhida, sempre dentro da tela (clamp). A largura
  // expandida encolhe para caber como card flutuante.
  function applyPos() {
    const p = player();
    if (!p || !mobile()) return;
    const pos = loadPos();
    if (!pos) return;
    p.classList.add('has-user-pos');
    if (!p.classList.contains('is-collapsed')) {
      p.style.setProperty('width', Math.min(340, window.innerWidth - MARGIN * 2) + 'px', 'important');
    } else {
      p.style.removeProperty('width');
    }
    const rect = p.getBoundingClientRect();
    const top = Math.max(MARGIN, Math.min(pos.top, maxTop(rect.height)));
    const left = pos.side === 'left' ? MARGIN : window.innerWidth - rect.width - MARGIN;
    p.style.setProperty('left', left + 'px', 'important');
    p.style.setProperty('right', 'auto', 'important');
    p.style.setProperty('top', top + 'px', 'important');
    p.style.setProperty('bottom', 'auto', 'important');
  }

  function ensureGrip() {
    const p = player();
    if (!p || p.querySelector('.trilha-drag-grip')) return;
    const grip = document.createElement('span');
    grip.className = 'trilha-drag-grip';
    grip.textContent = '⠿';
    grip.title = 'Arraste para mover o player. Toque duplo devolve ao lugar padrão.';
    grip.setAttribute('aria-hidden', 'true');
    p.insertBefore(grip, p.firstChild);
  }

  function isControl(target) {
    return target instanceof Element &&
      Boolean(target.closest('.trilha-toggle, .trilha-volume, input, button, a'));
  }

  document.addEventListener('pointerdown', (event) => {
    if (!mobile() || event.isPrimary === false) return;
    const p = player();
    if (!p || !(event.target instanceof Element) || !p.contains(event.target)) return;
    if (isControl(event.target)) return;
    const rect = p.getBoundingClientRect();
    drag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      moved: false,
    };
  }, true);

  document.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const p = player();
    if (!p) { drag = null; return; }
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    if (!drag.moved) {
      drag.moved = true;
      p.classList.add('is-dragging', 'has-user-pos');
      if (!p.classList.contains('is-collapsed')) {
        p.style.setProperty('width', Math.min(340, window.innerWidth - MARGIN * 2) + 'px', 'important');
      }
    }
    event.preventDefault();
    const rect = p.getBoundingClientRect();
    const left = Math.max(MARGIN, Math.min(event.clientX - drag.offsetX, window.innerWidth - rect.width - MARGIN));
    const top = Math.max(MARGIN, Math.min(event.clientY - drag.offsetY, maxTop(rect.height)));
    p.style.setProperty('left', left + 'px', 'important');
    p.style.setProperty('right', 'auto', 'important');
    p.style.setProperty('top', top + 'px', 'important');
    p.style.setProperty('bottom', 'auto', 'important');
  }, { capture: true, passive: false });

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const wasMoved = drag.moved;
    drag = null;
    const p = player();
    if (!p || !wasMoved) return;
    p.classList.remove('is-dragging');
    // Encaixe suave na borda lateral mais perto; altura é a escolhida.
    const rect = p.getBoundingClientRect();
    const side = rect.left + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right';
    savePos({ side, top: Math.round(rect.top) });
    applyPos();
    // O arrasto não vira clique: não expande a pílula nem pausa.
    suppressClickUntil = Date.now() + 350;
  }
  document.addEventListener('pointerup', endDrag, true);
  document.addEventListener('pointercancel', endDrag, true);

  document.addEventListener('click', (event) => {
    if (Date.now() >= suppressClickUntil) return;
    const p = player();
    if (p && event.target instanceof Element && p.contains(event.target)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);

  // Toque duplo na alça: volta ao lugar padrão.
  document.addEventListener('dblclick', (event) => {
    if (event.target instanceof Element && event.target.closest('.trilha-drag-grip')) {
      clearPos();
    }
  });

  // Minimizar/expandir/recolher muda o tamanho: reencaixa na borda.
  function watch() {
    const p = player();
    if (!p || p.dataset.dragWatch) return;
    p.dataset.dragWatch = '1';
    ensureGrip();
    new MutationObserver(() => { ensureGrip(); if (!drag) applyPos(); })
      .observe(p, { attributes: true, attributeFilter: ['class'], childList: true });
    applyPos();
  }

  const app = document.querySelector('#app-view');
  if (app) new MutationObserver(watch).observe(app, { childList: true, subtree: false });
  window.addEventListener('resize', () => { if (!drag) applyPos(); }, { passive: true });
  window.setInterval(watch, 1000);
  watch();
})();
