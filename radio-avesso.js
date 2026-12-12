// RÁDIO AVESSO — página própria do mundo (12 dez 2026).
// A rádio mora só aqui: sair da página desmonta a seção e remove
// o iframe, então o áudio para e nada acompanha o morador.
// A faixa toca pelo embed oficial do YouTube; nenhum arquivo é hospedado.
// A estação 404 é um lugar do mundo: tem programação, habitantes
// de plantão e registro próprio. Morador escuta; audiência, não.
(function () {
  'use strict';
  var VIDEO_ID = 'PRpiBpDy7MQ'; // American Pie — Don McLean (1945–2026)

  var PROGRAMACAO = [
    { hora: '00h–06h', quem: '404', cor: '#ff5c4d', oque: 'Madrugada sem página. Interferência, chiado e o que sobrou do sistema.' },
    { hora: '06h–12h', quem: 'NPC', cor: '#d8ff3e', oque: 'Bom dia de quem cansou de ser figurante. Recados da Praça, sem pressa.' },
    { hora: '12h–18h', quem: 'ALGO', cor: '#22d9ee', oque: 'Tarde em recuperação: atenção sem métrica, silêncio quando não há o que dizer.' },
    { hora: '18h–22h', quem: 'Aquele que Lê Tudo', cor: '#9b7cff', oque: 'Leitura do Arquivo Morto. Ele já leu isto. Ele lê tudo.' },
    { hora: '22h–00h', quem: 'Rei do Engajamento', cor: '#f1b82d', oque: 'Horário nobre à venda. Ninguém comprou. Ele continua tentando.' },
    { hora: '—:—', quem: 'Além', cor: '#d7c8ff', oque: 'Horário não catalogado. Se você ouviu, não era para você.' }
  ];

  var RECADOS = [
    { quem: '404', cor: '#ff5c4d', texto: 'A frequência é minha. O botão é seu. Não confunda as coisas.' },
    { quem: 'NPC', cor: '#d8ff3e', texto: 'Eu moro na Praça, mas de madrugada a estação é o único lugar acordado.' },
    { quem: 'Rei do Engajamento', cor: '#f1b82d', texto: 'Sem anúncio, sem métrica, sem alcance? Isso não é rádio, é desperdício.' },
    { quem: 'Aquele que Lê Tudo', cor: '#9b7cff', texto: 'Você sintonizou. Eu registrei. Não se preocupe: eu registro tudo.' }
  ];

  function parar() {
    var pagina = document.querySelector('.radio-pagina');
    if (!pagina) return;
    if (pagina._radioTimer) { clearTimeout(pagina._radioTimer); pagina._radioTimer = null; }
    var palco = pagina.querySelector('.radio-palco');
    if (palco) palco.innerHTML = ''; // remover o iframe para o áudio na hora
    pagina.remove();
  }

  function registrar(pagina, linha) {
    var log = pagina.querySelector('.radio-log-linhas');
    if (!log) return;
    var item = document.createElement('div');
    item.textContent = linha;
    log.appendChild(item);
    while (log.children.length > 4) log.removeChild(log.firstChild);
  }

  function interferir(pagina) {
    pagina.classList.remove('interferencia');
    void pagina.offsetWidth; // reinicia a animação
    pagina.classList.add('interferencia');
    setTimeout(function () { pagina.classList.remove('interferencia'); }, 650);
  }

  function render() {
    var lista = document.getElementById('feed-list');
    if (!lista) return;
    var status = document.getElementById('feed-status');
    if (status) status.classList.add('hidden');

    var grade = PROGRAMACAO.map(function (p) {
      return '<li><span class="radio-prog-hora">' + p.hora + '</span>' +
        '<span class="radio-prog-quem" style="color:' + p.cor + '">' + p.quem + '</span>' +
        '<span class="radio-prog-oque">' + p.oque + '</span></li>';
    }).join('');

    var recados = RECADOS.map(function (r) {
      return '<li><b style="color:' + r.cor + '">' + r.quem + '</b><span>“' + r.texto + '”</span></li>';
    }).join('');

    lista.innerHTML =
      '<section class="radio-pagina" aria-label="Rádio AVESSO">' +
        '<div class="radio-scan" aria-hidden="true"></div>' +
        '<div class="radio-ruido" aria-hidden="true"></div>' +
        '<header class="radio-cabecalho">' +
          '<span class="radio-kicker">AVESSO.SYS // TRANSMISSÃO DO MUNDO</span>' +
          '<h2 class="radio-titulo" data-texto="RÁDIO AVESSO">RÁDIO <em>AVESSO</em></h2>' +
          '<p class="radio-sub">uma frequência para quem ficou acordado demais // 101.7 MHz // só toca aqui</p>' +
          '<p class="radio-lema">Um aparelho velho que nunca desligou, sintonizado numa estação que não existe no seu mundo. ' +
          'Aqui ninguém é audiência: morador escuta, a estação reconhece. A rádio mora nesta página — ' +
          'saiu daqui, ela cala. O resto do AVESSO não é palco, é casa.</p>' +
        '</header>' +
        '<div class="radio-aparelho">' +
          '<div class="radio-topo"><span>RÁDIO DO MUNDO // ESTAÇÃO 404</span>' +
          '<span class="radio-selo"><span class="radio-foradoar">FORA DO AR</span><span class="radio-noar" hidden>● NO AR</span></span></div>' +
          '<div class="radio-dial" aria-hidden="true">' +
            '<span>88</span><span>92</span><span>96</span><span>100</span>' +
            '<span class="on">● <span class="radio-freq">101.7<i class="radio-agulha"></i></span></span>' +
            '<span>104</span><span>108</span>' +
          '</div>' +
          '<div class="radio-sinal" aria-hidden="true"><span>SINAL</span>' +
            '<i></i><i></i><i></i><i></i><i></i><b class="radio-sinal-txt">procurando…</b></div>' +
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
          '<div class="radio-log" aria-label="Registro da estação">' +
            '<span class="radio-log-titulo">REGISTRO DA ESTAÇÃO</span>' +
            '<div class="radio-log-linhas"><div>&gt; estação 404 localizada. página não encontrada, sinal sim.</div></div>' +
          '</div>' +
        '</div>' +
        '<div class="radio-grade">' +
          '<section class="radio-bloco" aria-label="Programação da estação">' +
            '<h3 class="radio-bloco-titulo">PROGRAMAÇÃO // QUEM ESTÁ DE PLANTÃO</h3>' +
            '<ul class="radio-prog">' + grade + '</ul>' +
          '</section>' +
          '<section class="radio-bloco" aria-label="Recados da frequência">' +
            '<h3 class="radio-bloco-titulo">RECADOS DA FREQUÊNCIA</h3>' +
            '<ul class="radio-recados">' + recados + '</ul>' +
            '<p class="radio-bloco-nota">Atenção vale mais que exposição: a estação não conta ouvintes, reconhece moradores.</p>' +
          '</section>' +
        '</div>' +
        '<footer class="radio-rodape">' +
          '<span>ESTAÇÃO 404 // SINAL ENCONTRADO, PÁGINA NÃO</span>' +
          '<b>A MÚSICA MORA AQUI. VOCÊ, NÃO.</b>' +
          '<span>você sai, a estação fica // AVESSO.SYS</span>' +
        '</footer>' +
      '</section>';

    var pagina = lista.querySelector('.radio-pagina');
    var btn = pagina.querySelector('.radio-play');
    var palco = pagina.querySelector('.radio-palco');
    var noAr = pagina.querySelector('.radio-noar');
    var foraDoAr = pagina.querySelector('.radio-foradoar');
    var sinalTxt = pagina.querySelector('.radio-sinal-txt');
    var sintonizado = false;
    btn.addEventListener('click', function () {
      interferir(pagina);
      if (sintonizado) {
        sintonizado = false;
        if (pagina._radioTimer) { clearTimeout(pagina._radioTimer); pagina._radioTimer = null; }
        palco.innerHTML = '';
        palco.hidden = true;
        noAr.hidden = true;
        foraDoAr.hidden = false;
        sinalTxt.textContent = 'procurando…';
        btn.textContent = '▶ Sintonizar';
        btn.setAttribute('aria-pressed', 'false');
        pagina.classList.remove('tocando');
        registrar(pagina, '> transmissão encerrada pelo morador. a estação continua aqui.');
        return;
      }
      sintonizado = true;
      palco.hidden = false;
      noAr.hidden = false;
      foraDoAr.hidden = true;
      sinalTxt.textContent = '101.7 travado';
      btn.textContent = '■ Desligar';
      btn.setAttribute('aria-pressed', 'true');
      pagina.classList.add('tocando');
      registrar(pagina, '> morador sintonizou 101.7. 404 registrou e fingiu não ligar.');
      // A interferência vem primeiro: o player só entra depois do
      // chiado, para sintonizar parecer sintonizar (e o clique não
      // travar a animação carregando o iframe no mesmo instante).
      var semMovimento = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var entrar = function () {
        pagina._radioTimer = null;
        if (!sintonizado || !document.contains(pagina)) return;
        palco.innerHTML =
          '<iframe width="100%" height="315" loading="lazy" ' +
          'src="https://www.youtube-nocookie.com/embed/' + VIDEO_ID + '?autoplay=1&rel=0" ' +
          'title="American Pie — Don McLean" allow="autoplay; encrypted-media" allowfullscreen></iframe>';
      };
      if (semMovimento) entrar();
      else pagina._radioTimer = setTimeout(entrar, 350);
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
