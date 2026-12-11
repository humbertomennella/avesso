// Reformulação mobile 2026-12-11 — PR C (perfil/Canto + notificações).
//
// Contrato novo, a partir da auditoria de 11/12 (itens 6/7):
//   - Meu Canto em abas de verdade que TROCAM a seção (canto /
//     álbum / recados / pessoas / inventário / ajustes): avatar
//     ~80px, nome ~28px quebrando palavra, ações >=44px, barra
//     rolável sem barra visível, só o painel ativo visível;
//     Ajustes (e-mail/senha/preferências do mundo) é painel
//     próprio, fora da rolagem principal; inventário genérico
//     continua existindo como aba própria (sem emblemas);
//   - perfil público com a mesma compactação/abas, ações
//     >=44px, "Ouvindo agora" sem duplicação (o badge da trilha
//     perde o texto e sobra só o controle), voltar sem misturar
//     telas (perfil velho some quando a aba já é o feed);
//   - notificações sem entulho: chips que cabem sem corte nem
//     barra visível, itens >=56px com ✓ de marcar lida >=44px,
//     abrir a central NÃO marca tudo como lido, fechar >=44px,
//     ações fixas no rodapé do painel acima da nav inferior,
//     vazio compacto, rótulos >=13px.
//
// Mesmo padrão dos specs mobile anteriores: sem sessão, markup
// sintético com as MESMAS classes/ids dos templates reais de
// app.js (renderProfile/openPublicProfile). As abas e a central
// são do mobile-ux.js real — aqui o comportamento roda de
// verdade, sem Supabase.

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

// Aba de mundo (perfil): applyAppTabLayout esconde feed-header,
// stories e compositor e marca a classe do corpo. Reproduz isso.
async function gotoCorner(page, kind) {
  await gotoAppView(page);
  await page.evaluate((corner) => {
    document.body.classList.remove('avesso-feed-home', 'avesso-own-corner', 'avesso-public-corner');
    document.body.classList.add(corner);
    document.querySelector('.feed-header')?.classList.add('hidden');
    document.querySelector('#stories-zone')?.classList.add('hidden');
    document.querySelector('.composer')?.classList.add('hidden');
    document.querySelector('#mobile-ux-composer-launcher')?.classList.add('hidden');
  }, kind);
}

async function injectOwnProfile(page) {
  await page.evaluate(() => {
    document.querySelector('#feed-list').innerHTML = `
      <section class="profile-control">
        <header class="profile-control-hero">
          <div class="profile-avatar-large">H</div>
          <div class="profile-hero-identity">
            <span class="section-code">MEU CANTO // IDENTIDADE</span>
            <div class="profile-name-listening-row">
              <h2><span class="identity-name">NomeBemCompridoSemEspaçoNenhum</span></h2>
              <div id="profile-hero-listening" class="profile-hero-listening profile-hero-listening-inline">
                <div class="now-playing-status"><span class="now-playing-eq"><i></i><i></i><i></i></span><span><b>♫ ouvindo agora</b><small>Faixa de teste — Banda Teste · spotify</small></span></div>
              </div>
            </div>
            <p>@humano_teste</p>
            <div id="profile-hero-corner-music"><div class="corner-music-badge active"><span class="now-playing-eq"><i></i><i></i><i></i></span><span><b>♫ sua trilha</b><small>Outra faixa — Outro artista</small></span></div></div>
            <button id="open-avatar-picker" type="button">mudar foto de perfil</button>
          </div>
        </header>
        <section class="inventory-control" id="profile-inventory"><span class="section-code">INVENTÁRIO</span><h2>O que é seu fica visível.</h2><div id="inventory-panel" class="inventory-grid"><p>item guardado</p></div></section>
        <section class="profile-story-section"><span class="section-code">STORIES</span><h2>24 horas de contexto questionável</h2><button id="profile-story-create" type="button">＋ postar story</button><div id="profile-story-list" class="profile-story-list"><p>story de teste</p></div></section>
        <section class="profile-posts-control"><span class="section-code">PUBLICAÇÕES</span><h2>Do feed para o seu Canto</h2><div id="profile-posts-list" class="profile-posts-list"><p>publicação de teste</p></div></section>
        <div class="profile-settings-grid">
          <section class="profile-settings-card"><span class="section-code">PERFIL</span><label>Nome exibido<input id="profile-display-name" value="Humano"></label><button id="save-profile-settings" type="button">salvar alterações</button></section>
          <section class="profile-settings-card security-card"><span class="section-code">CONTA // SEGURANÇA</span><p><b>E-mail</b><br>humano@teste.local</p><label>Nova senha<input id="profile-password" type="password"></label><button id="change-password" type="button">alterar senha</button></section>
        </div>
        <section class="wallpaper-control"><span class="section-code">AMBIENTE</span><h2>Papel de parede</h2><button id="choose-profile-wallpaper" type="button">MEU CANTO</button></section>
        <section class="corner-music-control"><span class="section-code">TRILHA</span><h2>Uma música entra antes da conversa</h2><button id="save-corner-music" type="button">salvar trilha</button></section>
        <section class="profile-album-control"><span class="section-code">ÁLBUM</span><h2>Seu álbum</h2><div id="profile-album" class="profile-album-grid"><p>foto de teste</p></div></section>
        <section class="profile-media-control"><span class="section-code">MÍDIA</span><h2>Sua fita, seu clipe, seu problema</h2><div id="profile-media-list" class="profile-media-grid"><p>mídia de teste</p></div></section>
        <section class="guestbook-section guestbook-own"><span class="section-code">RECADOS</span><h2>Recados no seu Canto</h2><div id="profile-guestbook" class="guestbook-list"><p>recado de teste</p></div></section>
        <section class="friends-control"><span class="section-code">PESSOAS</span><h2>Amigos</h2><div id="friends-panel"><p>amigo de teste</p></div></section>
        <section class="blocked-control"><span class="section-code">BLOQUEADOS</span><h2>Porta fechada também é interface</h2><div id="blocked-panel"><p>ninguém bloqueado</p></div></section>
      </section>
      <section class="world-preferences">
        <span class="section-code">MUNDO // NÍVEL DE INTERFERÊNCIA</span>
        <h2>Quanto o AVESSO pode entrar no seu Canto?</h2>
        <div class="world-mode-grid">
          <button class="world-mode-option" data-world-mode="observer" type="button"><strong>OBSERVADOR</strong><small>O mundo acontece.</small></button>
          <button class="world-mode-option active" data-world-mode="world" type="button"><strong>MUNDO</strong><small>Visitas e falas.</small></button>
          <button class="world-mode-option" data-world-mode="chaos" type="button"><strong>CAOS</strong><small>404 pode interagir.</small></button>
        </div>
        <div class="world-pref-foot"><span id="profile-world-status">MUNDO</span></div>
      </section>`;
  });
  await page.waitForSelector('.mobile-ux-profile-tabs', { state: 'visible' });
}

async function injectPublicProfile(page) {
  await page.evaluate(() => {
    document.querySelector('#feed-list').innerHTML = `
      <section class="public-profile">
        <button id="back-from-profile" class="back-button" type="button">← voltar</button>
        <header class="public-profile-hero">
          <div class="public-profile-avatar">P</div>
          <div class="public-profile-identity">
            <span class="section-code">CANTO // @pessoa</span>
            <div class="public-profile-name-row"><h1><span class="identity-name">PessoaComNomeCompridoDemais</span></h1><span class="public-presence"><i class="presence-dot online"></i> online</span></div>
            <p class="status-line">online, mas discutivelmente disponível</p>
            <div class="public-profile-sound-row">
              <div id="public-now-playing"><div class="now-playing-status"><span class="now-playing-eq"><i></i><i></i><i></i></span><span><b>♫ ouvindo agora</b><small>Faixa pública — Banda Pública</small></span></div></div>
              <div id="public-corner-music"><div class="corner-music-badge active"><span class="now-playing-eq"><i></i><i></i><i></i></span><span><b>♫ deixou ouvindo</b><small>Trilha do Canto — Artista</small></span><button id="public-corner-music-toggle" type="button">parar de ouvir</button></div></div>
            </div>
            <p class="public-profile-bio">Bio curta de teste.</p>
            <div class="public-profile-actions"><button data-message-friend="p1" type="button">↔ mensagem</button><button data-unfriend-public="f1" type="button">− desfazer amizade</button><button class="report-profile-button" data-report-profile="p1" type="button">⚑ denunciar</button></div>
          </div>
        </header>
        <section class="public-story-section"><span class="section-code">STORIES</span><h2>Stories</h2><div id="public-story-list" class="profile-story-list"><p>story público</p></div></section>
        <section class="public-posts profile-posts-control"><span class="section-code">PUBLICAÇÕES</span><h2>Publicações</h2><div id="public-posts-list" class="profile-posts-list"><p>publicação pública</p></div></section>
        <section class="guestbook-section public-guestbook"><span class="section-code">RECADOS</span><h2>Recados</h2><div id="public-guestbook-list" class="guestbook-list"><p>recado público</p></div></section>
        <section class="public-album"><h2>Álbum</h2><div id="public-album" class="profile-album-grid"><p>foto pública</p></div></section>
        <section class="public-media"><span class="section-code">MÍDIA</span><h2>Mídia publicada</h2><div id="public-media-list" class="profile-media-grid"><p>mídia pública</p></div></section>
      </section>`;
  });
  await page.waitForSelector('.mobile-ux-profile-tabs', { state: 'visible' });
}

function panelVisibility(page, selectors) {
  return page.evaluate((sels) => Object.fromEntries(sels.map((sel) => {
    const el = document.querySelector(sel);
    return [sel, el ? getComputedStyle(el).display !== 'none' : null];
  })), selectors);
}

test.describe('perfil/Canto + notificações mobile (PR C)', () => {
  test.skip(() => !test.info().project.name.startsWith('mobile-'), 'só mobile (<=820px)');

  test('meu Canto: hero compacto e abas que trocam a seção', async ({ page }) => {
    await gotoCorner(page, 'avesso-own-corner');
    await injectOwnProfile(page);

    const hero = await page.evaluate(() => {
      const avatar = document.querySelector('.profile-avatar-large');
      const name = document.querySelector('.profile-control-hero h2');
      const bar = document.querySelector('.mobile-ux-profile-tabs');
      const tabs = [...document.querySelectorAll('.mobile-ux-profile-tab')];
      const badge = document.querySelector('#profile-hero-corner-music .corner-music-badge');
      return {
        avatarW: avatar.getBoundingClientRect().width,
        avatarH: avatar.getBoundingClientRect().height,
        namePx: parseFloat(getComputedStyle(name).fontSize),
        nameWrap: getComputedStyle(name).overflowWrap,
        avatarActionH: document.querySelector('#open-avatar-picker').getBoundingClientRect().height,
        tabLabels: tabs.map((t) => t.textContent.trim()),
        tabHeights: tabs.map((t) => t.getBoundingClientRect().height),
        tabFonts: tabs.map((t) => parseFloat(getComputedStyle(t).fontSize)),
        barOverflowX: getComputedStyle(bar).overflowX,
        barScrollbar: getComputedStyle(bar).scrollbarWidth,
        barPosition: getComputedStyle(bar).position,
        // "Ouvindo agora" sem duplicação: com now-playing no
        // hero, o badge da trilha (sem controle) some.
        cornerBadgeDisplay: badge ? getComputedStyle(badge).display : null,
        sectionToggles: document.querySelectorAll('.mobile-ux-section-toggle').length,
      };
    });
    expect(hero.avatarW).toBeGreaterThanOrEqual(78);
    expect(hero.avatarW).toBeLessThanOrEqual(82);
    expect(hero.avatarH).toBeGreaterThanOrEqual(78);
    expect(hero.avatarH).toBeLessThanOrEqual(82);
    expect(hero.namePx).toBeGreaterThanOrEqual(27);
    expect(hero.namePx).toBeLessThanOrEqual(29);
    expect(hero.nameWrap).toBe('anywhere');
    expect(hero.avatarActionH).toBeGreaterThanOrEqual(44);
    expect(hero.tabLabels).toEqual(['publicações', 'álbum', 'recados', 'amigos', 'inventário', 'ajustes']);
    for (const h of hero.tabHeights) expect(h).toBeGreaterThanOrEqual(44);
    for (const f of hero.tabFonts) expect(f).toBeGreaterThanOrEqual(13);
    expect(hero.barOverflowX).toBe('auto');
    // scrollbar-width:none onde a propriedade existe; no
    // WebKit quem esconde é o ::-webkit-scrollbar (a
    // propriedade computada pode voltar 'auto'/vazia).
    expect(['none', 'auto', '']).toContain(hero.barScrollbar);
    expect(hero.barPosition).toBe('sticky');
    expect(hero.cornerBadgeDisplay).toBe('none');
    expect(hero.sectionToggles).toBe(0);

    // Padrão: aba canto (stories + publicações); o resto fora
    // da rolagem — inclusive ajustes e inventário.
    let vis = await panelVisibility(page, [
      '.profile-story-section', '.profile-posts-control', '.profile-album-control',
      '.profile-settings-grid', '.world-preferences', '.inventory-control', '.friends-control',
    ]);
    expect(vis).toEqual({
      '.profile-story-section': true,
      '.profile-posts-control': true,
      '.profile-album-control': false,
      '.profile-settings-grid': false,
      '.world-preferences': false,
      '.inventory-control': false,
      '.friends-control': false,
    });

    // Álbum troca de verdade: publicações somem.
    await page.locator('[data-mobile-profile-tab="album"]').click();
    vis = await panelVisibility(page, ['.profile-album-control', '.profile-media-control', '.profile-posts-control']);
    expect(vis).toEqual({ '.profile-album-control': true, '.profile-media-control': true, '.profile-posts-control': false });
    await expect(page.locator('[data-mobile-profile-tab="album"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-mobile-profile-tab="canto"]')).toHaveAttribute('aria-selected', 'false');

    // Inventário continua existindo, como seção própria.
    await page.locator('[data-mobile-profile-tab="inventario"]').click();
    vis = await panelVisibility(page, ['.inventory-control', '.profile-album-control']);
    expect(vis).toEqual({ '.inventory-control': true, '.profile-album-control': false });

    // Ajustes: e-mail/senha + wallpaper + trilha + bloqueados
    // + preferências do mundo, num painel só.
    await page.locator('[data-mobile-profile-tab="ajustes"]').click();
    vis = await panelVisibility(page, [
      '.profile-settings-grid', '.wallpaper-control', '.corner-music-control',
      '.blocked-control', '.world-preferences', '.profile-posts-control', '.inventory-control',
    ]);
    expect(vis).toEqual({
      '.profile-settings-grid': true,
      '.wallpaper-control': true,
      '.corner-music-control': true,
      '.blocked-control': true,
      '.world-preferences': true,
      '.profile-posts-control': false,
      '.inventory-control': false,
    });
    await expect(page.locator('.mobile-ux-profile-edit')).toContainText('fechar edição');
    await expect(page.locator('[data-world-mode="chaos"]')).toBeVisible();
    const worldBtnH = await page.evaluate(() =>
      document.querySelector('[data-world-mode="chaos"]').getBoundingClientRect().height);
    expect(worldBtnH).toBeGreaterThanOrEqual(44);

    // "fechar edição" volta para o canto.
    await page.locator('.mobile-ux-profile-edit').click();
    vis = await panelVisibility(page, ['.profile-posts-control', '.profile-settings-grid', '.world-preferences']);
    expect(vis).toEqual({ '.profile-posts-control': true, '.profile-settings-grid': false, '.world-preferences': false });
    await expect(page.locator('.mobile-ux-profile-edit')).toContainText('editar meu Canto');
  });

  test('perfil público: compacto, abas, som sem duplicação, voltar sem misturar', async ({ page }) => {
    await gotoCorner(page, 'avesso-public-corner');
    await injectPublicProfile(page);

    const m = await page.evaluate(() => {
      const avatar = document.querySelector('.public-profile-avatar');
      const name = document.querySelector('.public-profile h1');
      const badgeText = document.querySelector('#public-corner-music .corner-music-badge>span:nth-child(2)');
      const toggle = document.querySelector('#public-corner-music-toggle');
      return {
        avatarW: avatar.getBoundingClientRect().width,
        namePx: parseFloat(getComputedStyle(name).fontSize),
        nameWrap: getComputedStyle(name).overflowWrap,
        backH: document.querySelector('#back-from-profile').getBoundingClientRect().height,
        actionHeights: [...document.querySelectorAll('.public-profile-actions button')]
          .map((b) => b.getBoundingClientRect().height),
        tabLabels: [...document.querySelectorAll('.mobile-ux-profile-tab')].map((t) => t.textContent.trim()),
        badgeTextDisplay: badgeText ? getComputedStyle(badgeText).display : null,
        toggleVisible: toggle ? getComputedStyle(toggle).display !== 'none' : false,
        toggleH: toggle ? toggle.getBoundingClientRect().height : null,
      };
    });
    expect(m.avatarW).toBeGreaterThanOrEqual(78);
    expect(m.avatarW).toBeLessThanOrEqual(82);
    expect(m.namePx).toBeGreaterThanOrEqual(27);
    expect(m.namePx).toBeLessThanOrEqual(29);
    expect(m.nameWrap).toBe('anywhere');
    expect(m.backH).toBeGreaterThanOrEqual(44);
    for (const h of m.actionHeights) expect(h).toBeGreaterThanOrEqual(44);
    expect(m.tabLabels).toEqual(['publicações', 'recados', 'álbum']);
    // Duplicação resolvida sem perder o controle da trilha.
    expect(m.badgeTextDisplay).toBe('none');
    expect(m.toggleVisible).toBe(true);
    expect(m.toggleH).toBeGreaterThanOrEqual(44);

    let vis = await panelVisibility(page, ['.public-story-section', '.public-posts', '.public-guestbook', '.public-album']);
    expect(vis).toEqual({ '.public-story-section': true, '.public-posts': true, '.public-guestbook': false, '.public-album': false });

    await page.locator('[data-mobile-profile-tab="recados"]').click();
    vis = await panelVisibility(page, ['.public-guestbook', '.public-posts']);
    expect(vis).toEqual({ '.public-guestbook': true, '.public-posts': false });

    await page.locator('[data-mobile-profile-tab="album"]').click();
    vis = await panelVisibility(page, ['.public-album', '.public-media', '.public-guestbook']);
    expect(vis).toEqual({ '.public-album': true, '.public-media': true, '.public-guestbook': false });

    // Voltar: o app.js troca a aba (avesso-feed-home) antes de
    // o feed chegar; o perfil velho não pode ficar embaixo.
    await page.evaluate(() => {
      document.body.classList.remove('avesso-public-corner');
      document.body.classList.add('avesso-feed-home');
    });
    const stale = await page.evaluate(() =>
      getComputedStyle(document.querySelector('.public-profile')).display);
    expect(stale).toBe('none');
  });

  test('notificações: chips que cabem, ✓ por item, rodapé acima da nav, vazio compacto', async ({ page }) => {
    await gotoAppView(page);
    await page.evaluate(() => {
      document.body.classList.add('avesso-feed-home');
      const fire = (detail) => window.dispatchEvent(new CustomEvent('avesso:notification', { detail }));
      fire({ kind: 'message', title: 'Mensagem nova', body: 'alguém chamou no modem', target: { type: 'chat', id: 'c1' } });
      fire({ kind: 'interaction', title: 'Reação', body: 'infelizmente gostei', target: { type: 'post', id: 'p1' } });
      fire({ kind: 'interaction', title: 'Reação', body: 'isso prestou', target: { type: 'post', id: 'p1' } });
      fire({ kind: 'friend', title: 'Pedido de amizade', body: 'alguém quer entrar na sua lista', target: { type: 'profile', id: 'u1' } });
    });

    await page.locator('[data-mobile-more]').click();
    await page.locator('[data-mobile-ux-notifications]').click();
    const center = page.locator('#mobile-ux-notification-center');
    await expect(center).toHaveClass(/open/);
    await expect(center).toHaveAttribute('aria-hidden', 'false');
    await page.waitForTimeout(300); // transição de entrada (170ms) assenta

    // Abrir NÃO marca tudo como lido: as 3 linhas (mensagem,
    // interações agrupadas, amizade) seguem não lidas.
    await expect(center.locator('.mobile-ux-notification-item')).toHaveCount(3);
    await expect(center.locator('.mobile-ux-notification-item.unread')).toHaveCount(3);
    await expect(center).toContainText('2 interações recentes');

    const m = await page.evaluate(() => {
      const sheet = document.querySelector('#mobile-ux-notification-center');
      const filters = document.querySelector('.mobile-ux-notification-filters');
      const chips = [...document.querySelectorAll('.mobile-ux-notification-filters button')];
      const items = [...document.querySelectorAll('.mobile-ux-notification-item')];
      const marks = [...document.querySelectorAll('[data-mobile-mark-one]')];
      const footer = sheet.querySelector('footer');
      const nav = document.querySelector('.avesso-mobile-nav');
      const sheetRect = sheet.getBoundingClientRect();
      return {
        chipLabels: chips.map((c) => c.textContent.trim()),
        chipHeights: chips.map((c) => c.getBoundingClientRect().height),
        chipFonts: chips.map((c) => parseFloat(getComputedStyle(c).fontSize)),
        filtersFit: filters.scrollWidth <= filters.clientWidth + 1,
        filtersScrollbar: getComputedStyle(filters).scrollbarWidth,
        itemHeights: items.map((i) => i.getBoundingClientRect().height),
        markSizes: marks.map((b) => [b.getBoundingClientRect().width, b.getBoundingClientRect().height]),
        titlePx: parseFloat(getComputedStyle(document.querySelector('.mobile-ux-notification-open b')).fontSize),
        bodyPx: parseFloat(getComputedStyle(document.querySelector('.mobile-ux-notification-open em')).fontSize),
        timePx: parseFloat(getComputedStyle(document.querySelector('.mobile-ux-notification-open small')).fontSize),
        closeSize: (() => { const r = document.querySelector('[data-mobile-center-close]').getBoundingClientRect(); return [r.width, r.height]; })(),
        footerAtSheetBottom: Math.abs(footer.getBoundingClientRect().bottom - sheetRect.bottom) <= 1,
        footerBtnHeights: [...footer.querySelectorAll('button')].map((b) => b.getBoundingClientRect().height),
        sheetAboveNav: nav ? sheetRect.bottom <= nav.getBoundingClientRect().top + 1 : null,
        statsPresent: /6\/6\/18|desktop-notification-summary/.test(sheet.innerHTML),
      };
    });
    expect(m.chipLabels).toEqual(['tudo', 'mensagens', 'reações', 'pessoas']);
    for (const h of m.chipHeights) expect(h).toBeGreaterThanOrEqual(44);
    for (const f of m.chipFonts) expect(f).toBeGreaterThanOrEqual(13);
    expect(m.filtersFit).toBe(true);
    // Idem barra de abas: WebKit esconde pelo pseudo-elemento.
    expect(['none', 'auto', '']).toContain(m.filtersScrollbar);
    for (const h of m.itemHeights) expect(h).toBeGreaterThanOrEqual(56);
    expect(m.markSizes.length).toBe(3);
    for (const [w, h] of m.markSizes) { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); }
    expect(m.titlePx).toBeGreaterThanOrEqual(13);
    expect(m.bodyPx).toBeGreaterThanOrEqual(13);
    expect(m.timePx).toBeGreaterThanOrEqual(13);
    expect(m.closeSize[0]).toBeGreaterThanOrEqual(44);
    expect(m.closeSize[1]).toBeGreaterThanOrEqual(44);
    expect(m.footerAtSheetBottom).toBe(true);
    for (const h of m.footerBtnHeights) expect(h).toBeGreaterThanOrEqual(48);
    expect(m.sheetAboveNav).toBe(true);
    expect(m.statsPresent).toBe(false);

    // ✓ marca só aquele item (grupo inteiro), sem fechar.
    await center.locator('[data-mobile-mark-one]').first().click();
    await expect(center).toHaveClass(/open/);
    await expect(center.locator('.mobile-ux-notification-item.unread')).toHaveCount(2);
    await expect(center.locator('.mobile-ux-notification-read-state')).toHaveCount(1);

    // Filtro mensagens: só a mensagem.
    await center.locator('[data-notification-filter="messages"]').click();
    await expect(center.locator('.mobile-ux-notification-item')).toHaveCount(1);
    await expect(center).toContainText('Mensagem nova');

    // Marcar tudo no rodapé zera as não lidas.
    await center.locator('[data-notification-filter="all"]').click();
    await center.locator('[data-mobile-center-read]').click();
    await expect(center.locator('.mobile-ux-notification-item.unread')).toHaveCount(0);
    await expect(center.locator('[data-mobile-center-read]')).toBeDisabled();

    // Limpar: vazio compacto, sem tela preta enorme.
    await center.locator('[data-mobile-center-clear]').click();
    const empty = center.locator('.mobile-ux-notification-empty');
    await expect(empty).toBeVisible();
    await expect(empty).toContainText('Nada aqui.');
    const emptyH = await empty.evaluate((el) => el.getBoundingClientRect().height);
    const sheetH = await center.evaluate((el) => el.getBoundingClientRect().height);
    expect(emptyH).toBeLessThanOrEqual(110);
    expect(sheetH).toBeLessThanOrEqual(420);
    await expect(center.locator('[data-mobile-center-clear]')).toBeDisabled();

    await center.locator('[data-mobile-center-close]').click();
    await expect(center).not.toHaveClass(/open/);
  });
});
