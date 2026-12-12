// RÁDIO AVESSO — página própria do mundo (12 dez 2026).
// A rádio mora só aqui: sair da página desmonta a seção e remove
// o iframe, então o áudio para e nada acompanha o morador.
// A faixa toca pelo embed oficial do YouTube; nenhum arquivo é hospedado.
(function () {
  'use strict';
  var VIDEO_ID = 'PRpiBpDy7MQ'; // American Pie — Don McLean (1945–2026)

  function parar() {
    var pagina = document.querySelector('.radio-pagina');
    if (!pagina) return;
    var palco = pagina.querySelector('.radio-palco');
    if (palco) palco.innerHTML = ''; // remover o iframe para o áudio na hora
    pagina.remove();
  }

  function render() {
    var lista = document.getElementById('feed-list');
    if (!lista) return;
    var status = document.getElementById('feed-status');
    if (status) status.classList.add('hidden');
    lista.innerHTML =
      '<section class="radio-pagina" aria-label="Rádio AVESSO">' +
        '<div class="radio-scan" aria-hidden="true"></div>' +
        '<header class="radio-cabecalho">' +
          '<span class="radio-kicker">AVESSO.SYS // TRANSMISSÃO DO MUNDO</span>' +
          '<h2 class="radio-titulo">RÁDIO <em>AVESSO</em></h2>' +
          '<p class="radio-lema">Um aparelho velho que nunca desligou, sintonizado numa estação que não existe no seu mundo. ' +
          'A rádio mora nesta página: saiu daqui, ela cala — o resto do AVESSO não é palco, é casa.</p>' +
        '</header>' +
        '<div class="radio-aparelho">' +
          '<div class="radio-topo"><span>RÁDIO DO MUNDO // ESTAÇÃO 404</span><span class="radio-noar" hidden>● NO AR</span></div>' +
          '<div class="radio-dial" aria-hidden="true">' +
            '<span>88</span><span>92</span><span>96</span><span>100</span>' +
            '<span class="on">● 101.7</span><span>104</span><span>108</span>' +
            '<i class="radio-agulha"></i>' +
          '</div>' +
          '<div class="radio-agora">' +
            '<small>AGORA NA ESTAÇÃO 404</small>' +
            '<h3>American Pie</h3>' +
            '<p>Don McLean · 1945–2026 · homenagem</p>' +
          '</div>' +
          '<div class="radio-controles">' +
            '<button type="button" class="radio-play" aria-pressed="false">▶ Sintonizar</button>' +
            '<span class="radio-aviso">toca pelo player oficial · o rádio é do mundo, a faixa é dele</span>' +
          '</div>' +
          '<div class="radio-palco" hidden></div>' +
        '</div>' +
        '<footer class="radio-rodape">' +
          '<span>ESTAÇÃO 404 // SINAL ENCONTRADO, PÁGINA NÃO</span>' +
          '<b>A MÚSICA MORA AQUI. VOCÊ, NÃO.</b>' +
          '<span>AVESSO.SYS</span>' +
        '</footer>' +
      '</section>';

    var pagina = lista.querySelector('.radio-pagina');
    var btn = pagina.querySelector('.radio-play');
    var palco = pagina.querySelector('.radio-palco');
    var noAr = pagina.querySelector('.radio-noar');
    btn.addEventListener('click', function () {
      if (palco.querySelector('iframe')) {
        palco.innerHTML = '';
        palco.hidden = true;
        noAr.hidden = true;
        btn.textContent = '▶ Sintonizar';
        btn.setAttribute('aria-pressed', 'false');
        pagina.classList.remove('tocando');
        return;
      }
      palco.hidden = false;
      palco.innerHTML =
        '<iframe width="100%" height="315" loading="lazy" ' +
        'src="https://www.youtube-nocookie.com/embed/' + VIDEO_ID + '?autoplay=1&rel=0" ' +
        'title="American Pie — Don McLean" allow="autoplay; encrypted-media" allowfullscreen></iframe>';
      noAr.hidden = false;
      btn.textContent = '■ Desligar';
      btn.setAttribute('aria-pressed', 'true');
      pagina.classList.add('tocando');
    });
  }

  // Rede de segurança: qualquer troca de aba para fora da rádio
  // desmonta a página e para o áudio, mesmo se outro caminho de
  // navegação (atalho, deep link, proxy mobile) disparar a troca.
  document.addEventListener('click', function (ev) {
    var aba = ev.target.closest && ev.target.closest('[data-app-tab]');
    if (aba && aba.dataset.appTab !== 'radio') parar();
  }, true);

  window.AvessoRadio = { render: render, parar: parar };
})();
