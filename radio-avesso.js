// Rádio do Mundo — homenagem a Don McLean (1945–2026)
// A faixa toca pelo embed oficial do YouTube; nenhum arquivo é hospedado.
(function () {
  'use strict';
  var VIDEO_ID = 'PRpiBpDy7MQ';

  function montar(alvo) {
    if (!alvo || alvo.querySelector('.radio-avesso')) return;
    var secao = document.createElement('section');
    secao.className = 'radio-avesso';
    secao.setAttribute('aria-label', 'Rádio do mundo');
    secao.innerHTML =
      '<div class="radio-topo">RÁDIO DO MUNDO // ESTAÇÃO 404</div>' +
      '<div class="radio-dial" aria-hidden="true"><span>88</span><span>92</span><span>96</span>' +
      '<span class="on">● 101.7</span><span>104</span><span>108</span></div>' +
      '<div class="radio-dial-bar" aria-hidden="true"><i></i></div>' +
      '<h3>American Pie</h3>' +
      '<p>Don McLean · 1945–2026 · homenagem</p>' +
      '<button type="button" class="radio-play">▶ Sintonizar</button>' +
      '<div class="radio-palco" hidden></div>' +
      '<small>toca pelo player oficial · o rádio é do mundo, a faixa é dele</small>';
    alvo.insertBefore(secao, alvo.firstChild);
    var btn = secao.querySelector('.radio-play');
    var palco = secao.querySelector('.radio-palco');
    btn.addEventListener('click', function () {
      palco.hidden = false;
      palco.innerHTML =
        '<iframe width="100%" height="180" loading="lazy" ' +
        'src="https://www.youtube-nocookie.com/embed/' + VIDEO_ID + '?autoplay=1&rel=0" ' +
        'title="American Pie — Don McLean" allow="autoplay; encrypted-media" allowfullscreen></iframe>';
      btn.textContent = '■ No ar';
      btn.disabled = true;
    });
  }

  function tentarMontar() {
    var conteudo = document.getElementById('app-primary-content');
    if (conteudo) montar(conteudo);
  }

  document.addEventListener('click', function (ev) {
    var aba = ev.target.closest && ev.target.closest('[data-app-tab="plaza"]');
    if (!aba) return;
    // A Praça é renderizada pelo app.js; monta depois da troca de aba.
    setTimeout(tentarMontar, 700);
    setTimeout(tentarMontar, 1600);
  });
})();
