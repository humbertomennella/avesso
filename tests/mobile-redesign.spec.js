// Repaginação mobile 2026-12-10 (branch header-tema).
//
// Os 11 prints do celular + a auditoria como @avesso: layout pesado,
// informação demais por tela, tudo grande demais e apertado para o
// polegar. O redesign (só mobile, <=820px):
//   - feed: cabeçalho compacto (h1 1 linha), publicar ANTES das
//     stories, stories em círculos ~64px (PR A, sem colapso);
//   - composer aberto: anexos/visibilidade atrás de "＋ anexos";
//   - posts: meta em linha com o autor, ações 44px, reações sem
//     cobrir a tela, imagem com teto de 44dvh;
//   - sheet "mais": seções LUGARES / FERRAMENTAS / CONTA, com
//     desconectar por último (sempre, não só quando há 12 linhas);
//   - "seu canto": abas que trocam a seção (PR C; antes eram
//     seções colapsáveis empilhadas — ver mobile-profile-
//     notifications.spec.js);
//   - inventário: de 1 coluna gigante para 2 colunas compactas;
//   - praça: NPC compacto + 3 atalhos numa linha;
//   - habitantes: de cartão vertical (retrato 210px) para linha.
//
// Os testes de shell rodam sem sessão (mesmo padrão do
// theme-toggle.spec.js: unhide do #app-view). O conteúdo real
// (posts, inventário, habitantes, praça) só existe com sessão, então
// os testes de CSS usam markup sintético com as MESMAS classes dos
// templates reais de app.js — validam que as regras computam como
// desenhado, não o dado de produção.

import { test, expect } from '@playwright/test';

async function gotoHome(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => Boolean(document.documentElement.dataset.avessoPolish));
  await page.waitForFunction(() => Boolean(document.documentElement.dataset.avessoUi));
}

function isMobileViewport(page) {
  return (page.viewportSize()?.width ?? 0) < 821;
}

async function gotoAppView(page) {
  await gotoHome(page);
  await page.evaluate(() => {
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
    // Sem sessão o body não ganha avesso-feed-home (o app.js só põe
    // com perfil carregado); sem ela o launcher fica escondido.
    document.body.classList.add('avesso-feed-home');
  });
  // Espera o launcher existir e estar visível (o sync do mobile-ux
  // é via MutationObserver+rAF; tempo fixo falha em WebKit lento).
  await page.waitForFunction(() => {
    const launcher = document.querySelector('#mobile-ux-composer-launcher');
    const brand = document.querySelector('.mobile-topbar-brand');
    return launcher && getComputedStyle(launcher).display !== 'none'
      && brand && brand.getBoundingClientRect().height >= 43;
  }, null, { timeout: 8000 });
}

// A zona de stories é estática mas VAZIA sem sessão (o app.js só
// renderiza o cabeçalho + a tira com perfil carregado). O teste do
// colapso injeta o markup real do template de app.js.
async function injectStories(page) {
  await page.evaluate(() => {
    const zone = document.querySelector('#stories-zone');
    if (!zone || zone.querySelector('.stories-head')) return;
    zone.innerHTML = `
      <div class="stories-head"><span class="section-code">STORIES // 24H</span><div><b>temporário, como toda boa decisão na internet</b></div><button id="story-create-feed" type="button">＋ postar story</button></div>
      <div class="stories-strip">
        <button class="story-new-card" type="button"><span class="story-ring"><span class="story-avatar">A</span></span><b>seu story</b><small>24h e acabou</small></button>
        <button class="story-card compact" type="button"><span class="story-ring"><span class="story-avatar">B</span></span><span class="story-card-copy"><b>avesso</b><small>há 2h</small></span></button>
      </div>`;
  });
}

test.describe('repaginação mobile', () => {
  test.skip(() => !test.info().project.name.startsWith('mobile-'), 'só mobile (<=820px)');

  test('feed: cabeçalho compacto e stories acima do publicar', async ({ page }) => {
    await gotoAppView(page);
    const layout = await page.evaluate(() => {
      const h1 = document.querySelector('.feed-header h1');
      const launcher = document.querySelector('#mobile-ux-composer-launcher');
      const stories = document.querySelector('#stories-zone');
      const h1Style = h1 ? getComputedStyle(h1) : null;
      const brand = document.querySelector('.mobile-topbar-brand');
      return {
        h1FontPx: h1Style ? parseFloat(h1Style.fontSize) : null,
        // PR D (11/12): topbar compacto logo+busca+sino na
        // feed-header; o h1 do feed repete o launcher e fica só
        // para leitor de tela — a marca ocupa o lugar dele.
        h1SrOnly: h1 ? h1.getBoundingClientRect().width <= 1 : null,
        brandVisible: brand ? brand.getBoundingClientRect().height >= 43 : false,
        launcherVisible: launcher ? getComputedStyle(launcher).display !== 'none' : false,
        storiesAboveLauncher: launcher && stories ? stories.getBoundingClientRect().top < launcher.getBoundingClientRect().top : false,
      };
    });
    expect(layout.h1FontPx).not.toBeNull();
    expect(layout.h1FontPx).toBeLessThanOrEqual(22);
    expect(layout.h1SrOnly).toBe(true);
    expect(layout.brandVisible).toBe(true);
    expect(layout.launcherVisible).toBe(true);
    // Stories acima do compositor: pedido do Humberto (12/12).
    expect(layout.storiesAboveLauncher).toBe(true);
  });

  // PR A (2026-12-11) substituiu o colapso: círculos ~64px com nome
  // sempre visíveis, cabeçalho duplicado (e o botão "＋ postar
  // story", gêmeo do card "seu story") escondido no mobile.
  test('stories: círculos ~64px com nome, sem cabeçalho duplicado', async ({ page }) => {
    await gotoAppView(page);
    await injectStories(page);
    const m = await page.evaluate(() => {
      const head = document.querySelector('#stories-zone .stories-head');
      const ring = document.querySelector('#stories-zone .story-new-card .story-ring');
      const label = document.querySelector('#stories-zone .story-new-card>b');
      const strip = document.querySelector('#stories-zone .stories-strip');
      return {
        headDisplay: head ? getComputedStyle(head).display : null,
        ringWidth: ring ? ring.getBoundingClientRect().width : null,
        ringHeight: ring ? ring.getBoundingClientRect().height : null,
        labelVisible: label ? getComputedStyle(label).display !== 'none' : false,
        stripHeight: strip ? strip.getBoundingClientRect().height : null,
      };
    });
    expect(m.headDisplay).toBe('none');
    expect(m.ringWidth).toBeGreaterThanOrEqual(60);
    expect(m.ringWidth).toBeLessThanOrEqual(68);
    expect(m.ringHeight).toBeGreaterThanOrEqual(60);
    expect(m.ringHeight).toBeLessThanOrEqual(68);
    expect(m.labelVisible).toBe(true);
    expect(m.stripHeight).not.toBeNull();
    expect(m.stripHeight).toBeLessThanOrEqual(96);
  });

  test('composer: anexos colapsados por padrão e voltam com "＋ anexos"', async ({ page }) => {
    await gotoAppView(page);
    await page.locator('#mobile-ux-composer-launcher').click();
    const composer = page.locator('.mobile-ux-composer');
    await expect(composer).toHaveClass(/mobile-ux-open/);
    await expect(composer).toHaveClass(/mobile-ux-attachments-collapsed/);
    const hidden = await page.evaluate(() => {
      const media = document.querySelector('.mobile-ux-composer .media-composer');
      return media ? getComputedStyle(media).display === 'none' : false;
    });
    expect(hidden).toBe(true);
    const toggle = page.locator('.mobile-ux-composer-attachments-toggle');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveText('＋ anexos');
    await toggle.click();
    await expect(composer).not.toHaveClass(/mobile-ux-attachments-collapsed/);
    const shown = await page.evaluate(() => {
      const media = document.querySelector('.mobile-ux-composer .media-composer');
      return media ? getComputedStyle(media).display !== 'none' : false;
    });
    expect(shown).toBe(true);
    await expect(toggle).toHaveText('－ anexos');
  });

  test('menu mais: seções LUGARES / FERRAMENTAS / CONTA, desconectar por último', async ({ page }) => {
    await gotoAppView(page);
    const moreButton = page.locator('[data-mobile-more]');
    await expect(moreButton).toBeVisible();
    await moreButton.click();
    const sheet = page.locator('#avesso-mobile-more-sheet');
    await expect(sheet).toHaveClass(/open/);
    const order = await page.evaluate(() => {
      const children = [...document.querySelectorAll('#avesso-mobile-more-sheet > *')];
      return children.map((el) => {
        if (el.classList.contains('mobile-more-section')) return 'secao:' + el.textContent.trim().split(' ')[0];
        if (el.dataset?.mobileUxLogout) return 'logout';
        if (el.dataset?.avessoThemeToggle !== undefined && el.classList.contains('mobile-ux-theme-row')) return 'tema';
        return el.className || el.tagName;
      });
    });
    const idx = (name) => order.indexOf(name);
    expect(idx('secao:LUGARES')).toBeGreaterThanOrEqual(0);
    expect(idx('secao:FERRAMENTAS')).toBeGreaterThan(idx('secao:LUGARES'));
    expect(idx('secao:CONTA')).toBeGreaterThan(idx('secao:FERRAMENTAS'));
    expect(idx('tema')).toBeGreaterThan(idx('secao:FERRAMENTAS'));
    expect(idx('tema')).toBeLessThan(idx('secao:CONTA'));
    expect(idx('logout')).toBeGreaterThan(idx('secao:CONTA'));
    expect(idx('logout')).toBe(order.length - 1);
  });

  test('nav inferior: rótulos numa linha (sem quebra)', async ({ page }) => {
    await gotoAppView(page);
    const labels = await page.evaluate(() => {
      return [...document.querySelectorAll('.avesso-mobile-nav button[data-app-tab]')].map((b) => ({
        tab: b.dataset.appTab || b.textContent.trim().slice(0, 20),
        afterWhiteSpace: getComputedStyle(b, '::after').whiteSpace,
        noWrap: b.scrollWidth <= b.clientWidth + 1,
      }));
    });
    expect(labels.length).toBeGreaterThanOrEqual(5);
    for (const l of labels) {
      expect(l.afterWhiteSpace, `rótulo de ${l.tab}`).toBe('nowrap');
      expect(l.noWrap, `botão de ${l.tab} sem estouro`).toBe(true);
    }
  });

  test('sintético: post com meta em linha, ações 44px e reações compactas', async ({ page }) => {
    await gotoAppView(page);
    await page.evaluate(() => {
      document.querySelector('#feed-list').innerHTML = `
        <article class="post-card">
          <div class="post-route"><button class="mini-avatar">A</button><button class="user-link">ᙖᕮᕮᖇ₣ᑕ〇ᕮᒪᕼ〇</button><span class="arrow">→</span><span>comunidade</span><span class="post-meta">11h · 0 respostas</span></div>
          <div class="post-body">texto de teste</div>
          <div class="reaction-shell"><button class="reaction-trigger">♥ reagir</button><div class="acid-reactions"><button class="acid-reaction"><span>♥</span><em>infelizmente gostei</em></button><button class="acid-reaction"><span>✓</span><em>isso prestou</em></button></div></div>
          <div class="post-actions"><button>↳ entrar na conversa</button><button>↻ virar no feed</button><span class="need-tag">PRECISA DE ATENÇÃO</span></div>
        </article>`;
    });
    const m = await page.evaluate(() => {
      const shell = document.querySelector('.reaction-shell');
      shell?.classList.add('open');
      const route = document.querySelector('.post-route');
      const meta = document.querySelector('.post-route .post-meta');
      const target = route.querySelector('span:not(.post-meta):not(.arrow)');
      const rr = route.getBoundingClientRect();
      const mr = meta.getBoundingClientRect();
      const actions = [...document.querySelectorAll('.post-actions button')].map((b) => b.getBoundingClientRect().height);
      const cells = [...document.querySelectorAll('.acid-reaction')].map((b) => b.getBoundingClientRect().height);
      const tray = document.querySelector('.acid-reactions');
      return {
        // Mesma linha = centros verticais alinhados (a rota tem 63px
        // por causa do padding + avatar de 42px; comparar topos
        // falharia mesmo com o meta em linha).
        metaInline: Math.abs((mr.top + mr.height / 2) - (rr.top + rr.height / 2)) < 8,
        metaNoWrap: getComputedStyle(meta).whiteSpace === 'nowrap',
        targetNoWrap: target ? getComputedStyle(target).whiteSpace === 'nowrap' : false,
        routeSingleLine: rr.height <= 70,
        actionHeights: actions,
        cellHeights: cells,
        trayPosition: tray ? getComputedStyle(tray).position : null,
        trayBottomPx: tray ? parseFloat(getComputedStyle(tray).bottom) : null,
        viewportHeight: window.innerHeight,
      };
    });
    expect(m.metaInline).toBe(true);
    expect(m.metaNoWrap).toBe(true);
    expect(m.targetNoWrap).toBe(true);
    expect(m.routeSingleLine).toBe(true);
    for (const h of m.actionHeights) expect(h).toBeGreaterThanOrEqual(44);
    for (const h of m.cellHeights) expect(h).toBeGreaterThanOrEqual(48);
    // PR A: a bandeja virou folha inferior fixa acima da barra
    // inferior (nav ~68-70px + safe-area), não empurra o card.
    expect(m.trayPosition).toBe('fixed');
    expect(m.trayBottomPx).not.toBeNull();
    expect(m.trayBottomPx).toBeGreaterThanOrEqual(68);
  });

  test('sintético: inventário em 2 colunas compactas, habitantes em linha, praça com 3 atalhos', async ({ page }) => {
    await gotoAppView(page);
    await page.evaluate(() => {
      // PR C: perfil velho some com a aba no feed (voltar sem
      // misturar telas); o sintético do inventário é o Canto.
      document.body.classList.remove('avesso-feed-home');
      document.body.classList.add('avesso-own-corner');
      document.querySelector('#feed-list').innerHTML = `
        <div class="profile-control">
          <section class="inventory-control"><div class="inventory-heading"><span class="section-code">INVENTÁRIO</span><h2>Seu inventário</h2></div><div class="inventory-grid">
            <article class="inventory-card"><div class="inventory-art"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt=""></div><div class="inventory-copy"><span class="inventory-type">item · comum</span><h3>Item catalogado</h3><p>Descrição do item guardado no inventário.</p><small>não negociável</small></div><div class="inventory-action"><span class="inventory-state">catalogado</span><span class="inventory-soon">item catalogado</span></div></article>
            <article class="inventory-card"><div class="inventory-art"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt=""></div><div class="inventory-copy"><span class="inventory-type">item · comum</span><h3>Outro item</h3><p>Descrição longa demais para o celular.</p><small>não negociável</small></div><div class="inventory-action"><span class="inventory-state">catalogado</span><span class="inventory-soon">item catalogado</span></div></article>
          </div></section>
        </div>
        <section class="inhabitants-world"><header class="inhabitants-hero"><span class="world-kicker">AVESSO.EXE</span><h2>HABITANTES DO <em>AVESSO</em></h2><p>Texto de marketing longo que não cabe no celular.</p></header><div class="inhabitants-map">
          <article class="inhabitant-card"><div class="inhabitant-index">01</div><div class="inhabitant-portrait"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt=""></div><div class="inhabitant-copy"><span class="inhabitant-role">porteiro</span><h3>NPC</h3><p>Circula pela Praça Central, inicia pequenas missões sociais e cutuca conversas que ficaram sem companhia. É humano. Isso explica muita coisa.</p><div class="inhabitant-status"><span>praça</span><span>???</span></div><small>MISSÃO ATUAL</small></div></article>
        </div></section>
        <section class="plaza-world plaza-live"><div class="plaza-live-grid"><aside class="plaza-npc-live"><img class="character-hq plaza-npc-hq" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt=""><span>NPC // FIGURANTE EM PROMOÇÃO</span><h2>A praça fica aberta. O roteiro, nem sempre.</h2><p>Fale @npc no chat ou use um dos atalhos. Ele responde quando lembra que ganhou falas.</p><div class="plaza-actions"><button>pedir missão</button><button>perguntar rumor</button><button>conversar</button></div></aside></div></section>`;
    });
    const m = await page.evaluate(() => {
      const grid = document.querySelector('.profile-control .inventory-grid');
      const art = document.querySelector('.profile-control .inventory-art');
      const card = document.querySelector('.profile-control .inventory-card');
      const desc = document.querySelector('.profile-control .inventory-copy p');
      const inhab = document.querySelector('.inhabitant-card');
      const heroP = document.querySelector('.inhabitants-hero p');
      const actions = document.querySelector('.plaza-actions');
      const actionBtns = [...document.querySelectorAll('.plaza-actions button')];
      const plazaBtnFont = actionBtns[0] ? parseFloat(getComputedStyle(actionBtns[0]).fontSize) : null;
      return {
        gridCols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : null,
        artHeight: art ? art.getBoundingClientRect().height : null,
        cardHeight: card ? card.getBoundingClientRect().height : null,
        descHidden: desc ? getComputedStyle(desc).display === 'none' : false,
        inhabCols: inhab ? getComputedStyle(inhab).gridTemplateColumns : null,
        inhabHeight: inhab ? inhab.getBoundingClientRect().height : null,
        heroPHidden: heroP ? getComputedStyle(heroP).display === 'none' : false,
        plazaCols: actions ? getComputedStyle(actions).gridTemplateColumns.split(' ').length : null,
        plazaBtnHeights: actionBtns.map((b) => b.getBoundingClientRect().height),
        plazaBtnFont,
      };
    });
    expect(m.gridCols).toBe(2);
    expect(m.artHeight).toBeLessThanOrEqual(110);
    expect(m.cardHeight).toBeLessThan(300);
    expect(m.descHidden).toBe(true);
    expect(m.inhabCols).not.toBeNull();
    expect(m.inhabCols.startsWith('72px')).toBe(true);
    expect(m.inhabHeight).toBeLessThan(220);
    expect(m.heroPHidden).toBe(true);
    expect(m.plazaCols).toBe(3);
    for (const h of m.plazaBtnHeights) expect(h).toBeGreaterThanOrEqual(44);
    // PR B (2026-12-11): atalhos do NPC viraram chips legíveis
    // >=13px (antes .55rem truncado com elipse — micro-rótulo
    // funcional ilegível, auditoria item 10).
    expect(m.plazaBtnFont).not.toBeNull();
    expect(m.plazaBtnFont).toBeGreaterThanOrEqual(13);
  });
});
