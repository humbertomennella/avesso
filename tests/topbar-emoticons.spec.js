// PR D 2026-12-11 — topo + completar o vazio + avessícones.
//
// Pedido do Humberto: fora o "AGORA" da barra inicial (o painel
// AGORA.EXE da coluna direita e o Ctrl+Shift+A ficam), tema vira
// UM ÚNICO ÍCONE, desconectar também no topo, espaço vazio das
// colunas completado com conteúdo real (atalhos para abas
// existentes) e topbar compacto mobile (logo + busca + sino).
//
// Bug junto: no mobile o botão "avessícones" da resposta não
// abria — a paleta abria fora da viewport (.reply-emoticon-row
// .feed-emoticon-palette{top:100%} vencia a regra mobile).
// Agora principal, resposta e story abrem como folha fixa acima
// da barra inferior, com aria-expanded, fechar ao tocar fora e
// com Escape. Os handlers de resposta/story são delegação única
// (setupFeedEmoticons), então o markup sintético com as MESMAS
// classes/atributos dos templates reais exercita o caminho real.
//
// Mesmo padrão dos specs mobile: sem sessão, gotoAppView igual.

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
    document.body.classList.add('avesso-feed-home');
    document.querySelector('#feed-status')?.classList.add('hidden');
  });
  await page.waitForFunction(() => {
    const mobile = window.innerWidth < 821;
    return mobile
      ? document.querySelector('.mobile-topbar-brand')?.getBoundingClientRect().height >= 43
      : !!document.querySelector('#desktop-command-bar #logout');
  }, null, { timeout: 8000 });
}

function isMobile(page) {
  return (page.viewportSize()?.width ?? 0) < 821;
}

test.describe('PR D desktop: barra sem AGORA, tema-ícone, desconectar no topo', () => {
  test.skip(({ page }) => isMobile(page), 'só desktop (>=821px)');

  test('sem botão AGORA na barra, painel AGORA.EXE presente, ordem busca/notificações/tema/desconectar', async ({ page }) => {
    await gotoAppView(page);
    const bar = page.locator('#desktop-command-bar');
    await expect(bar).toBeVisible();
    await expect(bar.locator('[data-desktop-now]')).toHaveCount(0);
    await expect(bar).not.toContainText('AGORA');
    // O painel da coluna direita continua, com o "abrir ↗".
    const live = page.locator('#desktop-live-card');
    await expect(live).toBeVisible();
    await expect(live).toContainText('AGORA.EXE');
    await expect(live.locator('[data-desktop-live-open]')).toBeVisible();

    const order = await page.evaluate(() => {
      const left = (sel) => document.querySelector(sel)?.getBoundingClientRect().left ?? null;
      return {
        search: left('#desktop-command-bar [data-desktop-search-form]'),
        notifications: left('#desktop-command-bar [data-desktop-notifications]'),
        theme: left('#desktop-command-bar [data-avesso-theme-toggle]'),
        logout: left('#desktop-command-bar #logout'),
      };
    });
    expect(order.search).toBeLessThan(order.notifications);
    expect(order.notifications).toBeLessThan(order.theme);
    expect(order.theme).toBeLessThan(order.logout);
  });

  test('tema é um único ícone quadrado, texto fora da vista mas no DOM, e alterna', async ({ page }) => {
    await gotoAppView(page);
    const toggle = page.locator('#desktop-command-bar [data-avesso-theme-toggle]');
    await expect(toggle).toBeVisible();
    const m = await toggle.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        width: r.width,
        height: r.height,
        fontSize: parseFloat(getComputedStyle(el).fontSize),
        before: getComputedStyle(el, ':before').content,
        label: el.textContent.trim(),
        aria: el.getAttribute('aria-label'),
      };
    });
    expect(Math.abs(m.width - m.height)).toBeLessThanOrEqual(4);
    expect(m.width).toBeLessThanOrEqual(48);
    expect(m.fontSize).toBe(0);
    expect(m.before).toContain('◐');
    expect(m.label).toBe('tema: verde');
    expect(m.aria).toContain('Alternar tema');
    await toggle.click();
    await page.waitForFunction(() =>
      document.querySelector('#desktop-command-bar [data-avesso-theme-toggle]')?.textContent.trim() === 'tema: roxo');
    const after = await toggle.evaluate((el) => ({
      width: el.getBoundingClientRect().width,
      fontSize: parseFloat(getComputedStyle(el).fontSize),
    }));
    expect(after.width).toBeLessThanOrEqual(48);
    expect(after.fontSize).toBe(0);
  });

  test('desconectar do topo é o mesmo botão de baixo, movido, sem duplicar', async ({ page }) => {
    await gotoAppView(page);
    // Um único #logout, dentro da barra do topo, fora da sidebar,
    // com o rótulo original.
    await expect(page.locator('#logout')).toHaveCount(1);
    await expect(page.locator('.app-nav #logout')).toHaveCount(0);
    const logoutTop = page.locator('#desktop-command-bar #logout');
    await expect(logoutTop).toBeVisible();
    await expect(logoutTop).toHaveText('desconectar [esc]');
    // O handler REAL do app.js (markPresenceOffline + signOut)
    // continua no elemento movido: embrulha sem substituir, para
    // provar que o clique chega nele (bug 11/12: topo não saía).
    const hasRealHandler = await page.evaluate(() => {
      const el = document.querySelector('#logout');
      window.__logoutClicks = 0;
      const original = el.onclick;
      if (typeof original !== 'function') return false;
      el.onclick = async (e) => {
        window.__logoutClicks += 1;
        try { await original(e); } catch {}
      };
      return true;
    });
    expect(hasRealHandler).toBe(true);
    await logoutTop.click();
    expect(await page.evaluate(() => window.__logoutClicks)).toBe(1);
  });

  test('desconectar no topo tem o visual idêntico ao original da sidebar', async ({ page }) => {
    await gotoAppView(page);
    // Mede o MESMO elemento nos dois lugares: na barra do topo e,
    // temporariamente, de volta na sidebar (onde o visual original
    // é definido). Estilos computados e largura têm que ser iguais.
    const { top, sidebar } = await page.evaluate(() => {
      const el = document.querySelector('#logout');
      const bar = document.querySelector('#desktop-command-bar');
      const nav = document.querySelector('.app-nav');
      const props = ['backgroundColor', 'borderTopWidth', 'borderTopStyle',
        'borderTopColor', 'borderRadius', 'color', 'fontFamily', 'fontSize',
        'fontWeight', 'lineHeight', 'letterSpacing', 'paddingTop',
        'paddingRight', 'paddingBottom', 'paddingLeft', 'boxShadow',
        'textAlign', 'minHeight'];
      const measure = () => {
        const cs = getComputedStyle(el);
        const out = {};
        for (const p of props) out[p] = cs[p];
        out.width = Math.round(el.getBoundingClientRect().width);
        out.height = Math.round(el.getBoundingClientRect().height);
        return out;
      };
      const topStyles = measure();
      nav.appendChild(el);
      const sidebarStyles = measure();
      bar.appendChild(el);
      return { top: topStyles, sidebar: sidebarStyles };
    });
    expect(top).toEqual(sidebar);
  });

  test('coluna direita sem painel inventado, como era', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1050 });
    await gotoAppView(page);
    // Correção 11/12: nada de painel ATALHOS duplicando a sidebar.
    await expect(page.locator('.desktop-aside-shortcuts')).toHaveCount(0);
    await expect(page.locator('.app-aside')).not.toContainText('ATALHOS');
    const m = await page.evaluate(() => {
      const aside = document.querySelector('.app-aside');
      const last = aside.lastElementChild;
      const a = aside.getBoundingClientRect();
      const c = last.getBoundingClientRect();
      return {
        asideDisplay: getComputedStyle(aside).display,
        asideHeight: a.height,
        viewportHeight: window.innerHeight,
      };
    });
    expect(m.asideDisplay).toBe('flex');
    expect(m.asideHeight).toBeGreaterThan(m.viewportHeight - 60);
  });

  test('Canto: coluna social com altura útil sem painel inventado, álbum/mídia ocupam o resto', async ({ page }) => {
    await gotoAppView(page);
    await page.evaluate(() => {
      document.body.classList.remove('avesso-feed-home');
      document.body.classList.add('avesso-own-corner');
      document.querySelector('#feed-list').innerHTML = `
        <section class="profile-control">
          <div class="profile-control-hero"><div class="profile-hero-identity"><h2>Humano Teste</h2></div></div>
          <section class="profile-story-section"><h2>Stories</h2><div class="profile-story-list"></div></section>
          <section class="profile-posts-control"><h2>Publicações</h2><div class="profile-posts-list"></div></section>
          <section class="profile-album-control"><h2>Álbum</h2><div class="profile-album-grid"></div></section>
          <section class="profile-media-control"><h2>Mídia</h2><div class="profile-media-grid"></div></section>
          <section class="guestbook-section guestbook-own"><h2>Recados</h2><div class="guestbook-list"><p>um recado</p></div></section>
          <section class="friends-control"><h2>Amigos</h2><div id="friends-panel"><p>alguém</p></div></section>
        </section>`;
    });
    await expect(page.locator('.desktop-profile-shortcuts')).toHaveCount(0);
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const social = document.querySelector('.desktop-profile-social');
      const album = document.querySelector('.profile-album-control');
      const media = document.querySelector('.profile-media-control');
      const guestbookList = document.querySelector('.desktop-profile-social .guestbook-list');
      const s = social.getBoundingClientRect();
      return {
        socialHeight: s.height,
        viewportHeight: window.innerHeight,
        albumHeight: album.getBoundingClientRect().height,
        mediaHeight: media.getBoundingClientRect().height,
        guestbookListFlex: getComputedStyle(guestbookList).flexGrow,
      };
    });
    // Altura útil cheia (viewport menos as margens do shell).
    expect(m.socialHeight).toBeGreaterThan(m.viewportHeight - 80);
    // Álbum/mídia vazios não viram faixas finas: dividem o resto.
    expect(m.albumHeight).toBeGreaterThan(40);
    expect(m.mediaHeight).toBeGreaterThan(40);
    expect(Number(m.guestbookListFlex)).toBeGreaterThan(0);
  });
});

test.describe('PR D mobile: topbar compacto logo + busca + sino', () => {
  test.skip(({ page }) => !isMobile(page), 'só mobile (<=820px)');

  test('marca, busca e sino na feed-header, sem altura extra; busca dispara e sino abre a central com badge', async ({ page }) => {
    await gotoAppView(page);
    const brand = page.locator('.mobile-topbar-brand');
    const search = page.locator('[data-mobile-topbar-search]');
    const bell = page.locator('[data-mobile-topbar-notifications]');
    await expect(brand).toBeVisible();
    await expect(brand).toContainText('AVESSO');
    await expect(search).toBeVisible();
    await expect(bell).toBeVisible();
    const m = await page.evaluate(() => {
      const header = document.querySelector('.feed-header');
      const btn = document.querySelector('[data-mobile-topbar-search]');
      const h1 = document.querySelector('.feed-header h1');
      return {
        headerHeight: header.getBoundingClientRect().height,
        btnWidth: btn.getBoundingClientRect().width,
        btnHeight: btn.getBoundingClientRect().height,
        h1Width: h1.getBoundingClientRect().width,
      };
    });
    // Mesma altura de antes (linha de 44px + padding): o primeiro
    // post da PR A não desce. h1 vira só leitor de tela no feed.
    expect(m.headerHeight).toBeLessThanOrEqual(64);
    expect(m.btnWidth).toBeGreaterThanOrEqual(43);
    expect(m.btnHeight).toBeGreaterThanOrEqual(43);
    expect(m.h1Width).toBeLessThanOrEqual(1);

    await page.evaluate(() => {
      window.__searchOpens = 0;
      window.addEventListener('avesso:open-search', () => { window.__searchOpens += 1; });
    });
    await search.click();
    expect(await page.evaluate(() => window.__searchOpens)).toBe(1);
    await page.evaluate(() => document.querySelector('#avesso-discovery-dialog')?.close?.());

    // Badge de não-lidas no sino + central abre pelo sino.
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent('avesso:notification', {
        detail: { kind: 'interaction', title: 'alguém reagiu', body: 'infelizmente gostei', createdAt: Date.now() },
      }));
    });
    const badge = page.locator('[data-mobile-topbar-badge]');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText('1');
    await bell.click();
    const center = page.locator('#mobile-ux-notification-center');
    await expect(center).toBeVisible();
    await expect(center).toContainText('alguém reagiu');
  });
});

test.describe('PR D mobile: avessícones abrem dentro da viewport', () => {
  test.skip(({ page }) => !isMobile(page), 'só mobile (<=820px)');

  async function injectReply(page) {
    await page.evaluate(() => {
      document.querySelector('#feed-list').innerHTML = `
        <article class="post-card" data-post-card="p1">
          <p class="post-body">texto de teste</p>
          <div class="inline-reply" data-reply-box="p1">
            <label>RESPOSTA</label>
            <textarea maxlength="420" placeholder="Escreva algo"></textarea>
            <div class="reply-emoticon-row">
              <button type="button" data-reply-emoticons="p1" aria-haspopup="true" aria-expanded="false" aria-controls="reply-emoticon-palette-p1">☻ avessícones</button>
              <div class="feed-emoticon-palette hidden" id="reply-emoticon-palette-p1" data-reply-emoticon-palette="p1">
                <button type="button" data-reply-emoticon="🙃">🙃</button>
                <button type="button" data-reply-emoticon="💾">💾</button>
                <button type="button" data-reply-emoticon="( ͡° ͜ʖ ͡°)">( ͡° ͜ʖ ͡°)</button>
              </div>
            </div>
            <div><button data-reply-send="p1">publicar resposta</button></div>
          </div>
        </article>`;
    });
  }

  async function paletteMetrics(page, selector) {
    return page.evaluate((sel) => {
      const palette = document.querySelector(sel);
      const nav = document.querySelector('.avesso-mobile-nav');
      const r = palette.getBoundingClientRect();
      const buttons = [...palette.querySelectorAll('button')];
      return {
        hidden: palette.classList.contains('hidden'),
        position: getComputedStyle(palette).position,
        zIndex: Number(getComputedStyle(palette).zIndex),
        top: r.top, bottom: r.bottom, left: r.left, right: r.right,
        navTop: nav ? nav.getBoundingClientRect().top : null,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        minButtonHeight: Math.min(...buttons.map((b) => b.getBoundingClientRect().height)),
        minButtonWidth: Math.min(...buttons.map((b) => b.getBoundingClientRect().width)),
      };
    }, selector);
  }

  test('resposta: tocar abre acima da nav, escolher insere, tocar fora e Escape fecham', async ({ page }) => {
    await gotoAppView(page);
    await injectReply(page);
    const toggle = page.locator('[data-reply-emoticons="p1"]');
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const open = await paletteMetrics(page, '[data-reply-emoticon-palette="p1"]');
    expect(open.hidden).toBe(false);
    expect(open.position).toBe('fixed');
    expect(open.top).toBeGreaterThanOrEqual(0);
    expect(open.left).toBeGreaterThanOrEqual(0);
    expect(open.right).toBeLessThanOrEqual(open.viewportWidth);
    expect(open.bottom).toBeLessThanOrEqual(open.viewportHeight);
    // Acima da barra inferior, sem cobri-la; z acima da nav.
    expect(open.navTop).not.toBeNull();
    expect(open.bottom).toBeLessThanOrEqual(open.navTop + 1);
    expect(open.zIndex).toBeGreaterThan(50000);
    expect(open.minButtonHeight).toBeGreaterThanOrEqual(44);
    expect(open.minButtonWidth).toBeGreaterThanOrEqual(44);

    await page.locator('[data-reply-emoticon="🙃"]').click();
    await expect(page.locator('[data-reply-box="p1"] textarea')).toHaveValue(/🙃/);

    // Tocar fora fecha e o aria acompanha. Toque no topo da
    // tela: o centro do post pode estar atrás da folha fixa.
    await page.touchscreen.tap(195, 120);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect((await paletteMetrics(page, '[data-reply-emoticon-palette="p1"]')).hidden).toBe(true);

    // Reabre e Escape fecha.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect((await paletteMetrics(page, '[data-reply-emoticon-palette="p1"]')).hidden).toBe(true);
  });

  test('principal: paleta do compositor abre na viewport e insere no textarea', async ({ page }) => {
    await gotoAppView(page);
    // Abre o compositor pelo launcher e expande os anexos.
    await page.locator('#mobile-ux-composer-launcher').click();
    await expect(page.locator('.mobile-ux-composer')).toBeVisible();
    const attachments = page.locator('.mobile-ux-composer-attachments-toggle');
    if (await attachments.count()) await attachments.click();
    const toggle = page.locator('#post-emoticons');
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const open = await paletteMetrics(page, '#post-emoticon-palette');
    expect(open.hidden).toBe(false);
    expect(open.position).toBe('fixed');
    expect(open.top).toBeGreaterThanOrEqual(0);
    expect(open.left).toBeGreaterThanOrEqual(0);
    expect(open.right).toBeLessThanOrEqual(open.viewportWidth);
    expect(open.bottom).toBeLessThanOrEqual(open.viewportHeight);
    expect(open.minButtonHeight).toBeGreaterThanOrEqual(44);

    const first = page.locator('#post-emoticon-palette [data-post-emoticon]').first();
    const value = await first.getAttribute('data-post-emoticon');
    await first.click();
    await expect(page.locator('#post-body')).toHaveValue(new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect((await paletteMetrics(page, '#post-emoticon-palette')).hidden).toBe(true);
  });
});
