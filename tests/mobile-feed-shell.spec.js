// Reformulação mobile 2026-12-11 — PR A (feed + casca).
//
// Contrato novo, a partir da auditoria de 11/12:
//   - reações colapsadas no gatilho (resumo de ícones reais +
//     contagem); ao abrir, folha inferior fixa acima da barra
//     inferior/safe-area, 8 frases em linhas >=48px, sem empurrar
//     o card nem cobrir a navegação;
//   - selos PRECISA DE ATENÇÃO / VIRADO DO AVESSO compactos
//     (um selo pequeno; "virado por" redundante some no mobile);
//   - stories em círculos ~64px, um único "seu story" (o botão
//     duplicado "＋ postar story" some), sem cabeçalho duplicado;
//   - launcher do compositor de uma linha; visibilidade some
//     desabilitada (bug B3) e aparece >=44px quando habilitada;
//   - banner REDE INSTÁVEL, toast, notificações sociais e
//     encontro flutuante acima da barra inferior, fechar >=44px;
//   - primeiro post visível sem rolar (390x844 / 412x915).
//
// Mesmo padrão do mobile-redesign.spec.js: sem sessão, markup
// sintético com as MESMAS classes dos templates reais de app.js.
// Os handlers de reação (data-reaction-toggle/data-react-post e
// o fechamento ao clicar fora) só são ligados pelo renderFeed com
// sessão; aqui a folha é aberta pela classe .open, que é o que o
// handler alterna — o CSS computado é o contrato testável.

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
    // Feed carregado: o status de "conectando..." some (app.js).
    document.querySelector('#feed-status')?.classList.add('hidden');
  });
  await page.waitForTimeout(400);
}

const REACTIONS = [
  ['♥', 'infelizmente gostei', 3],
  ['✓', 'isso prestou', 2],
  ['▣', 'salvaria em disquete', 0],
  ['⌁', 'meu modem aprovou', 1],
  ['◉', 'humano detectado', 0],
  ['↩', 'li e me arrependi', 0],
  ['≋', 'infelizmente eu concordo', 0],
  ['⚡', 'deu pane, mas gostei', 0],
];

async function injectPost(page) {
  await page.evaluate((reactions) => {
    const rows = reactions.map(([icon, label, total]) =>
      `<button class="acid-reaction" data-react-post="p1" aria-pressed="false"><span>${icon}</span><em>${label}</em>${total ? `<b>${total}</b>` : ''}</button>`).join('');
    document.querySelector('#feed-list').innerHTML = `
      <article class="post-card" data-post-card="p1">
        <div class="post-route"><button class="mini-avatar profile-avatar-button">A</button><button class="user-link"><span class="identity-name">Humano Teste</span></button><span class="arrow">→</span><span>comunidade</span><span class="post-meta">11h · 0 respostas</span></div>
        <div class="post-turned-badge"><span>↻ VIRADO DO AVESSO</span><b>original: @alguem</b><small>virado por @humano</small></div>
        <p class="post-body">texto curto de teste, sem palco e sem KPI.</p>
        <div class="reaction-shell">
          <button type="button" class="reaction-trigger" data-reaction-toggle="p1" aria-expanded="false" aria-haspopup="true" aria-label="Abrir reações"><span aria-hidden="true">♥✓⌁</span><b>reagir</b><small>6</small></button>
          <div class="acid-reactions" aria-label="Reações do Avesso"><div class="acid-reactions-head" aria-hidden="true"><span></span><b>reagir // sem curtida genérica</b></div>${rows}</div>
        </div>
        <div class="post-actions"><button data-reply-toggle="p1">↳ entrar na conversa</button><button class="turn-feed-button" data-turn-post="p1">↻ virar no feed</button><span class="need-tag">PRECISA DE ATENÇÃO</span></div>
      </article>`;
  }, REACTIONS);
}

async function injectStories(page) {
  await page.evaluate(() => {
    const zone = document.querySelector('#stories-zone');
    zone.innerHTML = `
      <div class="stories-head"><div><span class="section-code">STORIES // 24H</span><b>temporário, como toda boa decisão na internet</b></div><button id="story-create-feed" type="button">＋ postar story</button></div>
      <div class="stories-strip">
        <button class="story-new-card" id="story-create-feed-card" type="button"><span class="story-ring self"><i>A</i><em>＋</em></span><b>seu story</b><small>24h e acabou</small></button>
        <button class="story-card compact" type="button"><span class="story-ring"><i>B</i></span><span class="story-card-copy"><b>avesso</b><small>público · 3h</small></span></button>
      </div>`;
  });
}

test.describe('PR A: feed + casca mobile', () => {
  test.skip(() => !test.info().project.name.startsWith('mobile-'), 'só mobile (<=820px)');

  test('reações: folha inferior fixa, linhas >=48px, acima da nav, sem empurrar o card', async ({ page }) => {
    await gotoAppView(page);
    await injectPost(page);
    const closed = await page.evaluate(() => {
      const card = document.querySelector('.post-card');
      const trigger = document.querySelector('.reaction-trigger');
      const tray = document.querySelector('.acid-reactions');
      return {
        cardHeight: card.getBoundingClientRect().height,
        triggerHeight: trigger.getBoundingClientRect().height,
        triggerFont: parseFloat(getComputedStyle(trigger).fontSize),
        triggerText: trigger.textContent.replace(/\s+/g, ' ').trim(),
        trayDisplay: getComputedStyle(tray).display,
      };
    });
    expect(closed.trayDisplay).toBe('none');
    expect(closed.triggerHeight).toBeGreaterThanOrEqual(44);
    expect(closed.triggerFont).toBeGreaterThanOrEqual(13);
    // Resumo compacto: ícones reais + contagem, sem dado inventado.
    expect(closed.triggerText).toContain('♥✓⌁');
    expect(closed.triggerText).toContain('6');

    const open = await page.evaluate(async () => {
      document.querySelector('.reaction-shell').classList.add('open');
      // Animação de entrada da folha (translateY 14px -> 0).
      await new Promise((resolve) => setTimeout(resolve, 300));
      const card = document.querySelector('.post-card');
      const tray = document.querySelector('.acid-reactions');
      const nav = document.querySelector('.avesso-mobile-nav');
      const head = document.querySelector('.acid-reactions-head');
      const rows = [...document.querySelectorAll('.acid-reaction')];
      const trayRect = tray.getBoundingClientRect();
      return {
        cardHeight: card.getBoundingClientRect().height,
        position: getComputedStyle(tray).position,
        bottomPx: parseFloat(getComputedStyle(tray).bottom),
        trayBottom: trayRect.bottom,
        trayTop: trayRect.top,
        trayLeft: trayRect.left,
        trayRight: trayRect.right,
        navTop: nav ? nav.getBoundingClientRect().top : null,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        headDisplay: getComputedStyle(head).display,
        headHandleWidth: head.querySelector('span').getBoundingClientRect().width,
        rowHeights: rows.map((r) => r.getBoundingClientRect().height),
        rowFonts: rows.map((r) => parseFloat(getComputedStyle(r.querySelector('em')).fontSize)),
        rowCount: rows.length,
      };
    });
    expect(open.rowCount).toBe(8);
    expect(open.position).toBe('fixed');
    // Acima da barra inferior + safe-area: bottom computado cobre a
    // altura da nav e a folha termina antes dela começar.
    expect(open.bottomPx).toBeGreaterThanOrEqual(68);
    expect(open.navTop).not.toBeNull();
    expect(open.trayBottom).toBeLessThanOrEqual(open.navTop + 1);
    // E encostada nela: folha ancorada na viewport, não no card
    // (backdrop-filter do card criava containing block e cortava
    // o topo da folha). Topo sempre visível.
    expect(open.trayBottom).toBeGreaterThan(open.navTop - 48);
    expect(open.trayTop).toBeGreaterThanOrEqual(0);
    expect(open.trayLeft).toBeGreaterThanOrEqual(0);
    expect(open.trayRight).toBeLessThanOrEqual(open.viewportWidth);
    expect(open.headDisplay).toBe('flex');
    expect(open.headHandleWidth).toBeGreaterThanOrEqual(36);
    for (const h of open.rowHeights) expect(h).toBeGreaterThanOrEqual(48);
    for (const f of open.rowFonts) expect(f).toBeGreaterThanOrEqual(13);
    // Folha fixa não empurra/estica o card.
    expect(Math.abs(open.cardHeight - closed.cardHeight)).toBeLessThanOrEqual(1);
  });

  test('card leve: selos compactos, autor/meta legíveis, ações >=44px', async ({ page }) => {
    await gotoAppView(page);
    await injectPost(page);
    const m = await page.evaluate(() => {
      const turned = document.querySelector('.post-turned-badge');
      const need = document.querySelector('.need-tag');
      const author = document.querySelector('.post-route .user-link');
      const meta = document.querySelector('.post-route .post-meta');
      const actions = [...document.querySelectorAll('.post-actions button')];
      return {
        turnedHeight: turned.getBoundingClientRect().height,
        turnedSmallDisplay: getComputedStyle(turned.querySelector('small')).display,
        turnedOriginalVisible: getComputedStyle(turned.querySelector('b')).display !== 'none',
        needHeight: need.getBoundingClientRect().height,
        needFont: parseFloat(getComputedStyle(need).fontSize),
        authorFont: parseFloat(getComputedStyle(author).fontSize),
        authorFamily: getComputedStyle(author).fontFamily,
        authorHeight: author.getBoundingClientRect().height,
        metaFont: parseFloat(getComputedStyle(meta).fontSize),
        actionHeights: actions.map((b) => b.getBoundingClientRect().height),
        actionFonts: actions.map((b) => parseFloat(getComputedStyle(b).fontSize)),
      };
    });
    expect(m.turnedHeight).toBeLessThanOrEqual(34);
    expect(m.turnedSmallDisplay).toBe('none');
    expect(m.turnedOriginalVisible).toBe(true);
    expect(m.needHeight).toBeLessThanOrEqual(32);
    expect(m.needFont).toBeGreaterThanOrEqual(12);
    expect(m.authorFont).toBeGreaterThanOrEqual(14);
    expect(m.authorFamily).not.toContain('Press Start');
    expect(m.authorHeight).toBeGreaterThanOrEqual(44);
    expect(m.metaFont).toBeGreaterThanOrEqual(13);
    for (const h of m.actionHeights) expect(h).toBeGreaterThanOrEqual(44);
    for (const f of m.actionFonts) expect(f).toBeGreaterThanOrEqual(13);
  });

  test('stories: círculos ~64px, um único "seu story", duplicado escondido', async ({ page }) => {
    await gotoAppView(page);
    await injectStories(page);
    const m = await page.evaluate(() => {
      const head = document.querySelector('#stories-zone .stories-head');
      const dup = document.querySelector('#story-create-feed');
      const own = document.querySelector('.story-new-card');
      const ring = own.querySelector('.story-ring');
      const label = own.querySelector('b');
      const small = own.querySelector('small');
      return {
        headDisplay: getComputedStyle(head).display,
        dupVisible: dup.getBoundingClientRect().height > 0 && getComputedStyle(dup).display !== 'none',
        ownVisible: own.getBoundingClientRect().height > 0,
        ringWidth: ring.getBoundingClientRect().width,
        ringHeight: ring.getBoundingClientRect().height,
        ringRadius: getComputedStyle(ring).borderTopLeftRadius,
        labelFont: parseFloat(getComputedStyle(label).fontSize),
        labelText: label.textContent.trim(),
        smallDisplay: getComputedStyle(small).display,
      };
    });
    expect(m.headDisplay).toBe('none');
    expect(m.dupVisible).toBe(false);
    expect(m.ownVisible).toBe(true);
    expect(m.labelText).toBe('seu story');
    expect(m.ringWidth).toBeGreaterThanOrEqual(60);
    expect(m.ringWidth).toBeLessThanOrEqual(68);
    expect(m.ringHeight).toBeGreaterThanOrEqual(60);
    expect(m.ringHeight).toBeLessThanOrEqual(68);
    // Círculo: raio de metade do anel (50% ou >=30px computados).
    expect(m.ringRadius.includes('%') ? parseFloat(m.ringRadius) : parseFloat(m.ringRadius) / m.ringWidth * 100)
      .toBeGreaterThanOrEqual(45);
    expect(m.labelFont).toBeGreaterThanOrEqual(13);
    expect(m.smallDisplay).toBe('none');
  });

  test('primeira tela: launcher de uma linha e primeiro post visível sem rolar', async ({ page }) => {
    await gotoAppView(page);
    await injectStories(page);
    await injectPost(page);
    const m = await page.evaluate(() => {
      const launcher = document.querySelector('#mobile-ux-composer-launcher');
      const label = launcher?.querySelector('b');
      const small = launcher?.querySelector('small');
      const h1 = document.querySelector('.feed-header h1');
      const code = document.querySelector('.feed-header .section-code');
      const post = document.querySelector('.post-card');
      const nav = document.querySelector('.avesso-mobile-nav');
      return {
        launcherHeight: launcher ? launcher.getBoundingClientRect().height : null,
        launcherFont: label ? parseFloat(getComputedStyle(label).fontSize) : null,
        launcherNoWrap: label ? getComputedStyle(label).whiteSpace === 'nowrap' : false,
        launcherSmallVisible: small ? getComputedStyle(small).display !== 'none' : false,
        h1Font: h1 ? parseFloat(getComputedStyle(h1).fontSize) : null,
        codeDisplay: code ? getComputedStyle(code).display : null,
        postTop: post ? post.getBoundingClientRect().top : null,
        navTop: nav ? nav.getBoundingClientRect().top : null,
        viewportHeight: window.innerHeight,
      };
    });
    expect(m.launcherHeight).not.toBeNull();
    expect(m.launcherHeight).toBeGreaterThanOrEqual(44);
    expect(m.launcherHeight).toBeLessThanOrEqual(58);
    expect(m.launcherFont).toBeGreaterThanOrEqual(14);
    expect(m.launcherNoWrap).toBe(true);
    expect(m.launcherSmallVisible).toBe(false);
    expect(m.h1Font).toBeLessThanOrEqual(22);
    expect(m.codeDisplay).toBe('none');
    expect(m.postTop).not.toBeNull();
    expect(m.postTop).toBeLessThan(m.viewportHeight);
    // O topo do primeiro post aparece acima da barra inferior.
    expect(m.navTop).not.toBeNull();
    expect(m.postTop).toBeLessThan(m.navTop);
  });

  test('compositor: visibilidade some desabilitada e aparece >=44px habilitada', async ({ page }) => {
    await gotoAppView(page);
    await page.locator('#mobile-ux-composer-launcher').click();
    const composer = page.locator('.mobile-ux-composer');
    await expect(composer).toHaveClass(/mobile-ux-open/);
    const visibility = page.locator('#post-visibility');
    // Comunidade: desabilitada no HTML e escondida no mobile (B3).
    await expect(visibility).toBeDisabled();
    await expect(visibility).toBeHidden();
    // Publicação dirigida habilita o controle (app.js faz
    // disabled=false): ele aparece utilizável mesmo com os
    // anexos ainda colapsados.
    await page.evaluate(() => { document.querySelector('#post-visibility').disabled = false; });
    await expect(visibility).toBeVisible();
    const box = await visibility.boundingBox();
    expect(box).not.toBeNull();
    expect(box.height).toBeGreaterThanOrEqual(44);
    // Voltou para comunidade: desabilita e some de novo.
    await page.evaluate(() => { document.querySelector('#post-visibility').disabled = true; });
    await expect(visibility).toBeHidden();
  });

  test('flutuantes: banner/toast/social/encontro acima da barra inferior', async ({ page }) => {
    await gotoAppView(page);
    const m = await page.evaluate(async () => {
      const nav = document.querySelector('.avesso-mobile-nav');
      const navTop = nav ? nav.getBoundingClientRect().top : window.innerHeight;

      const banner = document.createElement('div');
      banner.id = 'connection-status-banner';
      banner.className = 'connection-status-banner reconnecting';
      banner.textContent = 'REDE INSTÁVEL // realtime reconectando...';
      document.body.appendChild(banner);

      const toast = document.querySelector('#toast');
      toast.textContent = 'algo aconteceu';
      toast.classList.add('show');

      const host = document.createElement('div');
      host.id = 'social-notifications';
      host.className = 'social-notifications';
      host.innerHTML = '<button type="button" class="social-notification show"><span><b>ALGO ACONTECEU</b><small>alguém reagiu</small></span><i>×</i></button>';
      document.body.appendChild(host);

      const encounter = document.querySelector('#world-encounter');
      encounter.classList.remove('hidden');
      encounter.classList.add('msn-in');

      const network = document.createElement('div');
      network.id = 'mobile-network-state';
      network.className = 'mobile-network-state';
      network.textContent = 'SEM REDE';
      document.body.appendChild(network);

      // Toast/social entram com transição (translateY); mede o
      // estado final, que é onde eles ficam sobre a tela.
      await new Promise((resolve) => setTimeout(resolve, 500));
      const rect = (el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
      };
      return {
        navTop,
        viewportWidth: window.innerWidth,
        banner: rect(banner),
        bannerFont: parseFloat(getComputedStyle(banner).fontSize),
        toast: rect(toast),
        social: rect(host),
        socialClose: rect(host.querySelector('i')),
        encounter: rect(encounter),
        encounterClose: rect(document.querySelector('#encounter-close')),
        networkDisplay: getComputedStyle(network).display,
      };
    });
    for (const [name, r] of [['banner', m.banner], ['toast', m.toast], ['social', m.social], ['encontro', m.encounter]]) {
      expect(r.bottom, `${name} acima da barra inferior`).toBeLessThanOrEqual(m.navTop + 1);
      expect(r.top, `${name} sem cobrir o topo`).toBeGreaterThan(0);
      expect(r.left, `${name} contido à esquerda`).toBeGreaterThanOrEqual(0);
      expect(r.right, `${name} contido à direita`).toBeLessThanOrEqual(m.viewportWidth);
    }
    expect(m.bannerFont).toBeGreaterThanOrEqual(13);
    expect(m.socialClose.width).toBeGreaterThanOrEqual(44);
    expect(m.socialClose.height).toBeGreaterThanOrEqual(44);
    expect(m.encounterClose.width).toBeGreaterThanOrEqual(44);
    expect(m.encounterClose.height).toBeGreaterThanOrEqual(44);
    // Pill duplicado do banner canônico não aparece.
    expect(m.networkDisplay).toBe('none');
  });

  test('micro-rótulos: section-code legível >=13px sem fonte pixel', async ({ page }) => {
    await gotoAppView(page);
    const m = await page.evaluate(() => {
      document.querySelector('#feed-list').innerHTML = '<span class="section-code">FEED // TESTE</span>';
      const code = document.querySelector('#feed-list .section-code');
      return {
        font: parseFloat(getComputedStyle(code).fontSize),
        family: getComputedStyle(code).fontFamily,
      };
    });
    expect(m.font).toBeGreaterThanOrEqual(13);
    expect(m.family).not.toContain('Press Start');
  });
});
