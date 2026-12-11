// Reformulação mobile 2026-12-11 — PR B (Praça + DMs + lista).
//
// Contrato novo, a partir da auditoria de 11/12 (itens 4/5/6):
//   - Praça como chat em tela cheia útil: um cabeçalho (nome +
//     status realtime >=13px), NPC em chip + atalhos >=44px fora
//     da área de mensagens, log em altura útil, campo embaixo
//     acima da nav inferior/safe-area com enviar >=44px sempre
//     visível, mensagens >=14px;
//   - DM em tela cheia: um cabeçalho (avatar, nome, status),
//     fechar/opções/minimizar >=44px, tema escuro consistente com
//     o acento MSN do tema, laterais de avatar fora, ferramentas
//     >=44px, enviar SEMPRE visível (inclusive com campo vazio) e
//     microfone como botão separado;
//   - B18: fechar a DM escondia de verdade (.hidden vence o
//     display:flex!important do mobile);
//   - lista de conversas: avatar/nome/prévia/horário/não-lidas,
//     ordenada por atividade recente, amigos sem conversa em
//     seção secundária, itens >=56px.
//
// Mesmo padrão do mobile-feed-shell.spec.js: sem sessão, markup
// sintético com as MESMAS classes/ids dos templates reais de
// app.js. A lógica da lista e o sync do compositor são funções
// reais do app.js expostas em window.__avessoChatList — aqui elas
// rodam com dados sintéticos, sem Supabase.

import { test, expect } from '@playwright/test';

async function gotoAppView(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoPolish === '20261003-polish8');
  await page.waitForFunction(() => document.documentElement.dataset.avessoUi === '20261003-ui2');
  await page.evaluate(() => {
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
    document.querySelector('#feed-status')?.classList.add('hidden');
  });
  await page.waitForTimeout(400);
}

// Aba de mundo (praça/mensagens): applyAppTabLayout esconde feed-header,
// stories e compositor. Reproduz isso para medir a tela como ela fica.
async function gotoWorldTab(page) {
  await gotoAppView(page);
  await page.evaluate(() => {
    document.body.classList.remove('avesso-feed-home');
    document.querySelector('.feed-header')?.classList.add('hidden');
    document.querySelector('#stories-zone')?.classList.add('hidden');
    document.querySelector('.composer')?.classList.add('hidden');
    document.querySelector('#mobile-ux-composer-launcher')?.classList.add('hidden');
  });
}

async function injectPlaza(page) {
  await page.evaluate(() => {
    document.querySelector('#feed-list').innerHTML = `
      <section class="plaza-world plaza-live">
        <div class="plaza-sky"></div>
        <div class="plaza-sign">PRAÇA CENTRAL <small>bate-papo público dos desencontrados</small></div>
        <div class="plaza-buildings"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="plaza-live-grid">
          <aside class="plaza-npc-live">
            <span class="plaza-npc-chip" aria-hidden="true">falar com o NPC</span>
            <img class="character-hq plaza-npc-hq" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="">
            <span>NPC // FIGURANTE EM PROMOÇÃO</span>
            <h2>A praça fica aberta. O roteiro, nem sempre.</h2>
            <p>Fale <b>@npc</b> no chat ou use um dos atalhos.</p>
            <div class="plaza-actions"><button data-npc-prompt="Me dê uma missão secundária.">pedir missão</button><button data-npc-prompt="Qual é o rumor de hoje na Praça?">perguntar rumor</button><button data-npc-prompt="NPC, conversa comigo um pouco.">conversar</button></div>
          </aside>
          <section class="plaza-chat-room">
            <header><div><span class="section-code">PRAÇA // AO VIVO</span><h3>Praça Central</h3></div><span class="live-dot" id="plaza-realtime-status" role="status">● realtime // conectado</span></header>
            <div id="plaza-chat-log" class="plaza-chat-log">
              <article class="plaza-message"><button class="plaza-avatar">A</button><div><header><button class="user-link">Humano Teste</button><span>@humano · agora</span></header><p>alguém mais ouvindo o modem pensar?</p></div></article>
              <article class="plaza-message npc-message"><span class="plaza-msg-avatar">N</span><div><header><strong>NPC</strong><span>HABITANTE · 2min</span></header><p>Era parte do planejamento urbano. Confia.</p></div></article>
            </div>
            <form id="plaza-chat-form" class="plaza-chat-form"><input id="plaza-chat-input" maxlength="280" autocomplete="off" placeholder="Fale na Praça... @npc lê isto" aria-label="Mensagem para a Praça Central"><button type="submit" aria-label="Enviar mensagem para a Praça">enviar →</button></form>
          </section>
        </div>
      </section>`;
  });
}

async function injectDm(page) {
  await page.evaluate(() => {
    document.querySelector('#dm-floating-window')?.remove();
    const win = document.createElement('section');
    win.id = 'dm-floating-window';
    win.className = 'dm-floating-window theme-bbs_cyan';
    win.innerHTML = `
      <div class="dm-msn-titlebar" id="dm-floating-head">
        <span class="dm-msn-appmark">▓ AVESSO.MSG</span>
        <button id="dm-restore-name" class="dm-title-peer"><i class="presence-dot online"></i>Nome Bem Comprido da Pessoa</button>
        <span class="dm-msn-era">56K // 2026</span>
        <div class="dm-window-controls"><button id="dm-minimize" aria-label="Minimizar conversa" title="Minimizar">_</button><button id="dm-maximize" aria-label="Maximizar conversa" title="Maximizar">□</button><button id="dm-close" aria-label="Fechar conversa" title="Fechar">×</button></div>
      </div>
      <header class="dm-floating-head">
        <button class="mini-avatar profile-avatar-button" id="dm-peer-avatar">N</button>
        <div class="dm-peer-heading"><span class="dm-conversation-label">CONVERSANDO COM</span><div class="dm-peer-identity-row"><button class="dm-peer-name" id="dm-peer-profile-name"><span class="identity-name">Nome Bem Comprido da Pessoa</span></button><span id="dm-peer-status" class="dm-user-status hidden"></span><div id="dm-peer-listening" class="dm-listening-inline"></div></div><small><i class="presence-dot online"></i> online · @pessoa</small></div>
        <div class="dm-head-actions"><span class="dm-msn-status-orb online"></span><button id="dm-options" class="dm-kebab" aria-label="Opções da conversa" aria-expanded="false">•••</button></div>
        <div id="dm-options-menu" class="dm-options-menu dm-options-menu-head hidden">
          <button type="button" class="dm-options-mobile-close">× fechar</button>
          <div class="dm-options-user"><span class="mini-avatar">N</span><div><b>Nome Bem Comprido da Pessoa</b><small>@pessoa</small></div></div>
          <button id="dm-visit-profile">↗ visitar o Canto</button>
          <button id="dm-mute-peer">🔇 mutar notificações</button>
          <button id="dm-block-peer" class="danger">⊘ bloquear usuário</button>
        </div>
      </header>
      <div class="dm-window-body">
        <div id="dm-chat-search" class="dm-chat-search hidden"><input id="dm-chat-search-input" type="search" placeholder="buscar nesta conversa"><button id="dm-chat-search-close" type="button" aria-label="Fechar busca">×</button></div>
        <div class="dm-msn-conversation">
          <aside class="dm-msn-peer"><div class="dm-msn-peer-avatar">N</div><b>Nome</b><small>@pessoa</small></aside>
          <div class="dm-log" id="dm-log">
            <article class="dm-bubble theirs" data-dm-id="1"><p class="dm-message-body">oi, o modem aprovou sua mensagem</p><small class="dm-message-time">agora</small></article>
            <article class="dm-bubble mine" data-dm-id="2"><p class="dm-message-body">infelizmente eu concordo</p><small class="dm-message-time">agora · lida</small></article>
          </div>
          <aside class="dm-msn-self"><div class="dm-msn-self-avatar">E</div><b>Eu</b><small>@eu</small></aside>
        </div>
        <div id="dm-typing" class="dm-typing hidden">digitando...</div>
        <div id="dm-replying-to" class="dm-replying-to hidden"></div>
        <div class="dm-tools">
          <button id="dm-search" title="Buscar na conversa">⌕ buscar</button>
          <button id="dm-attention" title="Chamar atenção">⚡ chamar atenção</button>
          <button id="dm-attach" title="Enviar arquivo ou imagem">📎 arquivo</button>
          <input id="dm-file-input" type="file" hidden>
        </div>
        <form id="dm-form">
          <button id="dm-emoticons" class="dm-emoticon-trigger" type="button" aria-label="Escolher emoticon">☺</button>
          <input id="dm-input" maxlength="1000" autocomplete="off" placeholder="Digite uma mensagem..." aria-label="Mensagem">
          <button id="dm-voice-action" class="dm-voice-action" type="button" aria-label="Segure para gravar áudio"></button>
          <button id="dm-send-action" class="dm-send-action" type="submit" aria-label="Enviar mensagem"><b>ENVIAR →</b></button>
          <div id="dm-emoticon-palette" class="dm-emoticon-palette dm-emoticon-window hidden">
            <div class="dm-emoticon-window-head"><b>Emoticons</b><button id="dm-emoticon-close" type="button" aria-label="Fechar emoticons">×</button></div>
            <div class="dm-emoticon-grid"><button type="button">♥</button><button type="button">☺</button></div>
          </div>
        </form>
      </div>`;
    document.body.appendChild(win);
  });
}

function luminance(rgb) {
  const [r, g, b] = rgb.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

test.describe('PR B: praça + DMs + lista mobile', () => {
  test.skip(() => !test.info().project.name.startsWith('mobile-'), 'só mobile (<=820px)');

  test('praça: um cabeçalho, NPC chip fora das mensagens, log útil, campo acima da nav', async ({ page }) => {
    await gotoWorldTab(page);
    await injectPlaza(page);
    const m = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const rect = (el) => el.getBoundingClientRect();
      const nav = q('.avesso-mobile-nav');
      const log = q('#plaza-chat-log');
      const form = q('#plaza-chat-form');
      const actions = [...document.querySelectorAll('.plaza-actions button')];
      return {
        signDisplay: getComputedStyle(q('.plaza-sign')).display,
        buildingsDisplay: getComputedStyle(q('.plaza-buildings')).display,
        npcFigureDisplay: getComputedStyle(q('.plaza-npc-hq')).display,
        npcTitleDisplay: getComputedStyle(q('.plaza-npc-live>h2')).display,
        npcTextDisplay: getComputedStyle(q('.plaza-npc-live>p')).display,
        chipVisible: rect(q('.plaza-npc-chip')).height > 0,
        chipFont: parseFloat(getComputedStyle(q('.plaza-npc-chip')).fontSize),
        title: q('.plaza-chat-room h3').textContent.trim(),
        codeDisplay: getComputedStyle(q('.plaza-chat-room .section-code')).display,
        statusFont: parseFloat(getComputedStyle(q('#plaza-realtime-status')).fontSize),
        statusText: q('#plaza-realtime-status').textContent.trim(),
        actionHeights: actions.map((b) => rect(b).height),
        actionFonts: actions.map((b) => parseFloat(getComputedStyle(b).fontSize)),
        actionsBottom: rect(q('.plaza-actions')).bottom,
        logTop: rect(log).top,
        logHeight: rect(log).height,
        viewportHeight: window.innerHeight,
        messageFont: parseFloat(getComputedStyle(q('.plaza-message p')).fontSize),
        metaFont: parseFloat(getComputedStyle(q('.plaza-message header span')).fontSize),
        formBottom: rect(form).bottom,
        navTop: nav ? rect(nav).top : null,
        sendWidth: rect(q('#plaza-chat-form button')).width,
        sendHeight: rect(q('#plaza-chat-form button')).height,
        inputFont: parseFloat(getComputedStyle(q('#plaza-chat-input')).fontSize),
        inputHeight: rect(q('#plaza-chat-input')).height,
      };
    });
    // Sem cabeçalho duplo nem caixas decorativas comendo altura.
    expect(m.signDisplay).toBe('none');
    expect(m.buildingsDisplay).toBe('none');
    expect(m.npcFigureDisplay).toBe('none');
    expect(m.npcTitleDisplay).toBe('none');
    expect(m.npcTextDisplay).toBe('none');
    expect(m.codeDisplay).toBe('none');
    expect(m.title).toBe('Praça Central');
    expect(m.statusText).toContain('realtime');
    expect(m.statusFont).toBeGreaterThanOrEqual(13);
    // NPC = chip + atalhos >=44px legíveis, fora (acima) das mensagens.
    expect(m.chipVisible).toBe(true);
    expect(m.chipFont).toBeGreaterThanOrEqual(13);
    expect(m.actionHeights).toHaveLength(3);
    for (const h of m.actionHeights) expect(h).toBeGreaterThanOrEqual(44);
    for (const f of m.actionFonts) expect(f).toBeGreaterThanOrEqual(13);
    expect(m.actionsBottom).toBeLessThanOrEqual(m.logTop + 1);
    // Log ocupa a altura útil; mensagens legíveis.
    expect(m.logHeight).toBeGreaterThan(m.viewportHeight * 0.4);
    expect(m.messageFont).toBeGreaterThanOrEqual(14);
    expect(m.metaFont).toBeGreaterThanOrEqual(13);
    // Campo embaixo, acima da nav inferior, enviar sempre visível.
    expect(m.navTop).not.toBeNull();
    expect(m.formBottom).toBeLessThanOrEqual(m.navTop + 1);
    expect(m.formBottom).toBeGreaterThan(m.navTop - 64);
    expect(m.sendHeight).toBeGreaterThanOrEqual(44);
    expect(m.sendWidth).toBeGreaterThanOrEqual(44);
    expect(m.inputHeight).toBeGreaterThanOrEqual(44);
    expect(m.inputFont).toBeGreaterThanOrEqual(16);
  });

  test('DM: tela cheia escura, um cabeçalho, fechar/opções >=44px, sem laterais', async ({ page }) => {
    await gotoWorldTab(page);
    await injectDm(page);
    const m = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const rect = (el) => el.getBoundingClientRect();
      const nav = q('.avesso-mobile-nav');
      const win = q('#dm-floating-window');
      return {
        appmarkDisplay: getComputedStyle(q('.dm-msn-appmark')).display,
        titlePeerDisplay: getComputedStyle(q('#dm-restore-name')).display,
        labelDisplay: getComputedStyle(q('.dm-conversation-label')).display,
        peerSideDisplay: getComputedStyle(q('.dm-msn-peer')).display,
        selfSideDisplay: getComputedStyle(q('.dm-msn-self')).display,
        nameFont: parseFloat(getComputedStyle(q('#dm-peer-profile-name')).fontSize),
        nameWrap: getComputedStyle(q('#dm-peer-profile-name')).whiteSpace,
        statusFont: parseFloat(getComputedStyle(q('.dm-peer-heading>small')).fontSize),
        close: { w: rect(q('#dm-close')).width, h: rect(q('#dm-close')).height },
        minimize: { w: rect(q('#dm-minimize')).width, h: rect(q('#dm-minimize')).height },
        options: { w: rect(q('#dm-options')).width, h: rect(q('#dm-options')).height },
        avatar: { w: rect(q('#dm-peer-avatar')).width, h: rect(q('#dm-peer-avatar')).height },
        headBg: getComputedStyle(q('.dm-floating-head')).backgroundColor,
        logBg: getComputedStyle(q('#dm-log')).backgroundColor,
        bubbleBg: getComputedStyle(q('.dm-bubble.theirs')).backgroundColor,
        bubbleFont: parseFloat(getComputedStyle(q('.dm-bubble p')).fontSize),
        timeFont: parseFloat(getComputedStyle(q('.dm-message-time')).fontSize),
        logHeight: rect(q('#dm-log')).height,
        viewportHeight: window.innerHeight,
        winBottom: rect(win).bottom,
        navTop: nav ? rect(nav).top : null,
        toolHeights: [...document.querySelectorAll('.dm-tools>button')].map((b) => rect(b).height),
        toolFonts: [...document.querySelectorAll('.dm-tools>button')].map((b) => parseFloat(getComputedStyle(b).fontSize)),
      };
    });
    // Um cabeçalho só: titlebar e laterais fora.
    expect(m.appmarkDisplay).toBe('none');
    expect(m.titlePeerDisplay).toBe('none');
    expect(m.labelDisplay).toBe('none');
    expect(m.peerSideDisplay).toBe('none');
    expect(m.selfSideDisplay).toBe('none');
    // Nome sem truncar feio (quebra), status legível.
    expect(m.nameFont).toBeGreaterThanOrEqual(16);
    expect(m.nameWrap).toBe('normal');
    expect(m.statusFont).toBeGreaterThanOrEqual(13);
    for (const c of [m.close, m.minimize, m.options, m.avatar]) {
      expect(c.w).toBeGreaterThanOrEqual(44);
      expect(c.h).toBeGreaterThanOrEqual(44);
    }
    // Tema escuro consistente (antes mudava para claro no mobile).
    expect(luminance(m.headBg)).toBeLessThan(0.25);
    expect(luminance(m.logBg)).toBeLessThan(0.25);
    expect(luminance(m.bubbleBg)).toBeLessThan(0.3);
    expect(m.bubbleFont).toBeGreaterThanOrEqual(14);
    expect(m.timeFont).toBeGreaterThanOrEqual(13);
    expect(m.logHeight).toBeGreaterThan(m.viewportHeight * 0.35);
    // Janela termina acima da nav inferior.
    expect(m.navTop).not.toBeNull();
    expect(m.winBottom).toBeLessThanOrEqual(m.navTop + 1);
    for (const h of m.toolHeights) expect(h).toBeGreaterThanOrEqual(44);
    for (const f of m.toolFonts) expect(f).toBeGreaterThanOrEqual(13);
  });

  test('DM: enviar sempre visível (vazio e com texto), microfone separado', async ({ page }) => {
    await gotoWorldTab(page);
    await injectDm(page);
    const empty = await page.evaluate(() => {
      window.__avessoChatList.syncDmComposerAction();
      const send = document.querySelector('#dm-send-action');
      const mic = document.querySelector('#dm-voice-action');
      const nav = document.querySelector('.avesso-mobile-nav');
      return {
        sendVisible: send.getBoundingClientRect().height > 0 && getComputedStyle(send).display !== 'none',
        sendType: send.type,
        sendText: send.textContent.trim(),
        sendW: send.getBoundingClientRect().width,
        sendH: send.getBoundingClientRect().height,
        sendBottom: send.getBoundingClientRect().bottom,
        navTop: nav ? nav.getBoundingClientRect().top : null,
        micVisible: mic.getBoundingClientRect().height > 0,
        micType: mic.type,
        micW: mic.getBoundingClientRect().width,
        micH: mic.getBoundingClientRect().height,
        micLabel: mic.getAttribute('aria-label'),
        separate: send !== mic && !send.contains(mic) && !mic.contains(send),
      };
    });
    expect(empty.sendVisible).toBe(true);
    expect(empty.sendType).toBe('submit');
    expect(empty.sendText).toContain('ENVIAR');
    expect(empty.sendW).toBeGreaterThanOrEqual(44);
    expect(empty.sendH).toBeGreaterThanOrEqual(44);
    expect(empty.navTop).not.toBeNull();
    expect(empty.sendBottom).toBeLessThanOrEqual(empty.navTop + 1);
    expect(empty.micVisible).toBe(true);
    expect(empty.micType).toBe('button');
    expect(empty.micW).toBeGreaterThanOrEqual(44);
    expect(empty.micH).toBeGreaterThanOrEqual(44);
    expect(empty.micLabel).toContain('gravar áudio');
    expect(empty.separate).toBe(true);

    const typed = await page.evaluate(() => {
      const input = document.querySelector('#dm-input');
      input.value = 'mensagem de teste';
      window.__avessoChatList.syncDmComposerAction();
      const send = document.querySelector('#dm-send-action');
      const mic = document.querySelector('#dm-voice-action');
      return {
        sendVisible: send.getBoundingClientRect().height > 0,
        sendType: send.type,
        sendReady: send.classList.contains('text-ready'),
        micVisible: mic.getBoundingClientRect().height > 0,
        micLabel: mic.getAttribute('aria-label'),
      };
    });
    expect(typed.sendVisible).toBe(true);
    expect(typed.sendType).toBe('submit');
    expect(typed.sendReady).toBe(true);
    // Com texto o microfone continua existindo (não é o enviar disfarçado).
    expect(typed.micVisible).toBe(true);
    expect(typed.micLabel).toContain('gravar áudio');
  });

  test('B18: .hidden fecha a DM de verdade no mobile; minimizada fica acima da nav', async ({ page }) => {
    await gotoWorldTab(page);
    await injectDm(page);
    const m = await page.evaluate(() => {
      const win = document.querySelector('#dm-floating-window');
      const nav = document.querySelector('.avesso-mobile-nav');
      const openDisplay = getComputedStyle(win).display;
      win.classList.add('hidden');
      const closedDisplay = getComputedStyle(win).display;
      const closedHeight = win.getBoundingClientRect().height;
      win.classList.remove('hidden');
      win.classList.add('minimized');
      const title = document.querySelector('#dm-restore-name');
      return {
        openDisplay,
        closedDisplay,
        closedHeight,
        minimizedHeight: win.getBoundingClientRect().height,
        minimizedBottom: win.getBoundingClientRect().bottom,
        navTop: nav ? nav.getBoundingClientRect().top : null,
        titleVisible: title.getBoundingClientRect().height > 0,
        titleFont: parseFloat(getComputedStyle(title).fontSize),
        closeH: document.querySelector('#dm-close').getBoundingClientRect().height,
      };
    });
    expect(m.openDisplay).not.toBe('none');
    expect(m.closedDisplay).toBe('none');
    expect(m.closedHeight).toBe(0);
    expect(m.titleVisible).toBe(true);
    expect(m.titleFont).toBeGreaterThanOrEqual(14);
    expect(m.closeH).toBeGreaterThanOrEqual(44);
    expect(m.navTop).not.toBeNull();
    expect(m.minimizedBottom).toBeLessThanOrEqual(m.navTop + 1);
    expect(m.minimizedHeight).toBeLessThanOrEqual(64);
  });

  test('DM: opções em folha escura com linhas >=48px e fechar >=44px', async ({ page }) => {
    await gotoWorldTab(page);
    await injectDm(page);
    const m = await page.evaluate(async () => {
      const win = document.querySelector('#dm-floating-window');
      const menu = document.querySelector('#dm-options-menu');
      win.classList.add('options-open');
      menu.classList.remove('hidden');
      // Animação de entrada do menu (scale .985 -> 1): mede o final.
      await new Promise((resolve) => setTimeout(resolve, 350));
      const rows = [...menu.querySelectorAll(':scope>button:not(.dm-options-mobile-close)')];
      return {
        menuBg: getComputedStyle(menu).backgroundColor,
        rowHeights: rows.map((b) => b.getBoundingClientRect().height),
        rowFonts: rows.map((b) => parseFloat(getComputedStyle(b).fontSize)),
        closeH: menu.querySelector('.dm-options-mobile-close').getBoundingClientRect().height,
        menuBottom: menu.getBoundingClientRect().bottom,
        winBottom: win.getBoundingClientRect().bottom,
      };
    });
    expect(luminance(m.menuBg)).toBeLessThan(0.25);
    for (const h of m.rowHeights) expect(h).toBeGreaterThanOrEqual(48);
    for (const f of m.rowFonts) expect(f).toBeGreaterThanOrEqual(14);
    expect(m.closeH).toBeGreaterThanOrEqual(44);
    expect(m.menuBottom).toBeLessThanOrEqual(m.winBottom + 1);
  });

  test('lista: lógica real (prévia, horário, ordenação, não-lidas, amigos sem conversa)', async ({ page }) => {
    await gotoWorldTab(page);
    const m = await page.evaluate(() => {
      const { buildConversationList, conversationPreview, conversationTimeLabel } = window.__avessoChatList;
      const me = 'me';
      const now = new Date(2026, 11, 11, 15, 30); // 11/12/2026 15:30 local
      const friends = [
        { id: 'a', display_name: 'Ana' },
        { id: 'b', display_name: 'Beto' },
        { id: 'c', display_name: 'Cida' },
        { id: 'd', display_name: 'Duda' },
      ];
      // Ordenadas desc, como a query entrega.
      const rows = [
        { id: '5', sender_id: 'b', recipient_id: me, body: 'última do Beto', message_kind: 'text', created_at: '2026-12-11T14:00:00' },
        { id: '4', sender_id: me, recipient_id: 'a', body: '', message_kind: 'image', attachment_type: 'image/png', created_at: '2026-12-11T13:00:00' },
        { id: '3', sender_id: 'a', recipient_id: me, body: 'oi', message_kind: 'text', created_at: '2026-12-11T12:00:00' },
        { id: '2', sender_id: 'c', recipient_id: me, body: 'Mensagem de voz · 7s', message_kind: 'audio', created_at: '2026-12-10T20:00:00' },
        { id: '1', sender_id: 'x', recipient_id: me, body: 'não é amigo', message_kind: 'text', created_at: '2026-12-11T15:00:00' },
      ];
      const { conversations, idle } = buildConversationList(friends, rows, { b: 3, c: 1 }, me);
      return {
        order: conversations.map((c) => c.friend.id),
        unread: conversations.map((c) => c.unread),
        idle: idle.map((f) => f.id),
        previewMineImage: conversationPreview(rows[1], me),
        previewAudio: conversationPreview(rows[3], me),
        previewText: conversationPreview({ sender_id: 'a', body: '  oi\n  sumida  ', message_kind: 'text' }, me),
        previewFile: conversationPreview({ sender_id: 'a', message_kind: 'file', attachment_name: 'contrato.pdf' }, me),
        previewDeleted: conversationPreview({ sender_id: me, body: 'segredo', message_kind: 'deleted', deleted_at: '2026-12-11T10:00:00' }, me),
        previewAttention: conversationPreview({ sender_id: 'a', message_kind: 'attention', body: 'CHAMAR ATENÇÃO' }, me),
        previewLong: conversationPreview({ sender_id: 'a', body: 'x'.repeat(200), message_kind: 'text' }, me),
        timeToday: conversationTimeLabel('2026-12-11T09:05:00', now),
        timeYesterday: conversationTimeLabel('2026-12-10T23:59:00', now),
        timeOldYear: conversationTimeLabel('2025-01-02T10:00:00', now),
      };
    });
    // Atividade recente primeiro; última mensagem de cada par; quem
    // não é amigo não entra; sem conversa vai para a seção secundária.
    expect(m.order).toEqual(['b', 'a', 'c']);
    expect(m.unread).toEqual([3, 0, 1]);
    expect(m.idle).toEqual(['d']);
    expect(m.previewMineImage).toBe('você: ▧ imagem');
    expect(m.previewAudio).toBe('🎙 áudio');
    expect(m.previewText).toBe('oi sumida');
    expect(m.previewFile).toBe('▤ contrato.pdf');
    expect(m.previewDeleted).toBe('você: mensagem apagada');
    expect(m.previewAttention).toContain('chamou atenção');
    expect(m.previewLong.length).toBeLessThanOrEqual(91);
    expect(m.previewLong.endsWith('…')).toBe(true);
    expect(m.timeToday).toBe('09:05');
    expect(m.timeYesterday).toBe('10/12');
    expect(m.timeOldYear).toBe('02/01/25');
  });

  test('lista: linhas >=56px com prévia truncada, horário, selo e seção de amigos', async ({ page }) => {
    await gotoWorldTab(page);
    await page.evaluate(() => {
      document.querySelector('#feed-list').innerHTML = `
        <section class="messages-hub">
          <header class="messages-hub-head"><div><span class="section-code">MSN.EXE // AMIZADES HUMANAS</span><h2>Conversas</h2><p>Sua lista de gente que você aceitou voluntariamente.</p></div>
          <div class="messages-head-controls"><label class="presence-picker">aparecer como <select id="presence-mode-select"><option value="online">● online</option></select></label><button id="notification-permission-button" class="notification-permission-button">ativar notificações</button></div></header>
          <h3 class="messages-section-title">conversas // atividade recente</h3>
          <div class="conversation-list">
            <button class="conversation-row has-unread" data-open-chat="b" aria-label="Abrir conversa com Beto, 3 não lidas">
              <span class="conversation-avatar"><span class="mini-avatar">B</span><i class="presence-dot online"></i></span>
              <span class="conversation-main">
                <span class="conversation-top"><b>Beto</b><time datetime="2026-12-11T14:00:00">14:00</time></span>
                <span class="conversation-bottom"><small class="conversation-preview">uma prévia bem longa que precisa truncar com elipse em vez de empurrar o selo para fora da tela do celular</small><strong class="friend-unread-badge">3</strong></span>
              </span>
            </button>
            <button class="conversation-row" data-open-chat="a">
              <span class="conversation-avatar"><span class="mini-avatar">A</span><i class="presence-dot away"></i></span>
              <span class="conversation-main">
                <span class="conversation-top"><b>Ana</b><time datetime="2026-12-10T20:00:00">10/12</time></span>
                <span class="conversation-bottom"><small class="conversation-preview">você: ▧ imagem</small></span>
              </span>
            </button>
          </div>
          <h3 class="messages-section-title">amigos // iniciar conversa</h3>
          <div class="compact-friend-grid">
            <button class="compact-friend" data-open-chat="d"><span class="mini-avatar">D</span><span><b>Duda</b><small>@duda · iniciar conversa</small></span><i class="presence-dot offline"></i><em>offline</em></button>
          </div>
        </section>`;
    });
    const m = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const rows = [...document.querySelectorAll('.conversation-row')];
      const preview = q('.conversation-row.has-unread .conversation-preview');
      const badge = q('.friend-unread-badge');
      return {
        headPDisplay: getComputedStyle(q('.messages-hub-head p')).display,
        titleFont: parseFloat(getComputedStyle(q('.messages-section-title')).fontSize),
        rowHeights: rows.map((r) => r.getBoundingClientRect().height),
        nameFont: parseFloat(getComputedStyle(q('.conversation-top b')).fontSize),
        timeFont: parseFloat(getComputedStyle(q('.conversation-top time')).fontSize),
        timeText: q('.conversation-top time').textContent.trim(),
        previewFont: parseFloat(getComputedStyle(preview).fontSize),
        previewTruncates: preview.scrollWidth > preview.clientWidth,
        badgeVisible: badge.getBoundingClientRect().width > 0,
        badgeRight: badge.getBoundingClientRect().right,
        rowRight: rows[0].getBoundingClientRect().right,
        idleHeight: q('.compact-friend').getBoundingClientRect().height,
        idleSmallFont: parseFloat(getComputedStyle(q('.compact-friend small')).fontSize),
        selectHeight: q('#presence-mode-select').getBoundingClientRect().height,
        notifHeight: q('#notification-permission-button').getBoundingClientRect().height,
        viewportWidth: window.innerWidth,
      };
    });
    expect(m.headPDisplay).toBe('none');
    expect(m.titleFont).toBeGreaterThanOrEqual(13);
    for (const h of m.rowHeights) expect(h).toBeGreaterThanOrEqual(56);
    expect(m.nameFont).toBeGreaterThanOrEqual(15);
    expect(m.timeFont).toBeGreaterThanOrEqual(13);
    expect(m.timeText).toBe('14:00');
    expect(m.previewFont).toBeGreaterThanOrEqual(13);
    expect(m.previewTruncates).toBe(true);
    expect(m.badgeVisible).toBe(true);
    expect(m.badgeRight).toBeLessThanOrEqual(m.rowRight);
    expect(m.badgeRight).toBeLessThanOrEqual(m.viewportWidth);
    expect(m.idleHeight).toBeGreaterThanOrEqual(56);
    expect(m.idleSmallFont).toBeGreaterThanOrEqual(13);
    expect(m.selectHeight).toBeGreaterThanOrEqual(44);
    expect(m.notifHeight).toBeGreaterThanOrEqual(44);
  });
});
