/* AVESSO Praça x Player (mobile) — 12 dez 2026, pedido 21:52.
   Na Praça (chat) o mini player minimiza em pílula no canto
   inferior direito, para não disputar espaço com a escrita.
   Tocar na pílula (fora do botão de pause) expande por 8s —
   pause e volume voltam — e depois minimiza de novo.
   Focar o campo de escrever minimiza na hora.
   Fora da Praça, nada muda: o recolher por rolagem do
   trilha-player.js continua mandando. Só mobile (<=820px). */
(() => {
  'use strict';
  const MQ = '(max-width: 820px)';
  let expandedUntil = 0;
  let minimizedByUs = false;

  const player = () => document.querySelector('.trilha-player');
  const inChat = () => Boolean(document.querySelector('.plaza-world'));

  function minimize() {
    const p = player();
    if (!p) return;
    p.classList.add('is-collapsed');
    p.dataset.collapsed = 'true';
    document.body.classList.add('avesso-chat-min');
    minimizedByUs = true;
  }

  function expand() {
    const p = player();
    if (!p) return;
    p.classList.remove('is-collapsed');
    p.dataset.collapsed = 'false';
    document.body.classList.remove('avesso-chat-min');
    minimizedByUs = false;
    expandedUntil = Date.now() + 8000;
  }

  function release() {
    if (document.body.classList.contains('avesso-chat-min')) document.body.classList.remove('avesso-chat-min');
    if (minimizedByUs) {
      const p = player();
      if (p) { p.classList.remove('is-collapsed'); p.dataset.collapsed = 'false'; }
      minimizedByUs = false;
    }
  }

  function sync() {
    if (!window.matchMedia(MQ).matches || !inChat()) { release(); return; }
    if (Date.now() < expandedUntil) return;
    minimize();
  }

  document.addEventListener('click', (event) => {
    const p = player();
    if (!p || !minimizedByUs || !inChat()) return;
    if (!(event.target instanceof Element) || !p.contains(event.target)) return;
    // Pause continua pause; o resto da pílula expande.
    if (event.target.closest('.trilha-toggle')) return;
    expand();
  }, true);

  document.addEventListener('focusin', (event) => {
    if (event.target instanceof Element && event.target.closest('.plaza-chat-form')) {
      expandedUntil = 0;
      sync();
    }
  });

  // A Praça entra/sai do DOM ao trocar de aba: observa leve e
  // confere num intervalo curto como rede de segurança.
  const app = document.querySelector('#app-view');
  if (app) new MutationObserver(sync).observe(app, { childList: true, subtree: false });
  window.setInterval(sync, 1000);
  window.addEventListener('resize', sync, { passive: true });
  sync();
})();
