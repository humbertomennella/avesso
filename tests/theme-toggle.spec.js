import { test, expect } from '@playwright/test';

// Regressão do flash de tema: o avesso-ui.js injetava o poster-rockstar.css
// de forma assíncrona (queueMicrotask + DOMContentLoaded), então o verde
// da base pintava primeiro e o roxo chegava milissegundos depois — sem
// nenhuma escolha do usuário. Agora a escolha vive em localStorage
// ('avesso-theme': 'verde' | 'roxo', padrão verde), o <head> aplica o
// roxo salvo de forma síncrona antes do primeiro quadro, e três botões
// [data-avesso-theme-toggle] alternam o tema:
//   - .site-header (tela de login, preenchido);
//   - #desktop-command-bar (header logado, preenchido como o de login);
//   - linha do menu "mais" no mobile (preenchida; o botão do app-nav foi
//     removido em 2026-12-10 — no mobile ele nem existia por desenho, o
//     nav vira barra inferior e o botão era display:none).
// O roxo é só uma camada visual: nenhuma paleta foi alterada.
// PR D (11/12): o botão da barra virou um único ícone (◐) — o texto
// "tema: verde/roxo" continua no DOM e é o que este spec lê, só não
// aparece. Ele vive entre o espaçador e o desconectar do topo; o
// teste do header verifica as caixas e que ele cabe inteiro na barra
// (antes, o botão do nav era coberto pelo sair — regressão do CI #68;
// o sintoma a evitar é o item empurrado para fora da barra e cortado,
// como no print de 2026-12-10).

const GREEN = '#d8ff3e';
const PURPLE = '#ff2dbd';
const NEON = '#ff2e9e';

// Cada teste nasce com um contexto novo (localStorage vazio); não é
// preciso limpar a escolha antes do goto — e limpar no reload apagaria
// a persistência que o teste de recarregar precisa preservar.
async function gotoHome(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoPolish === '20261003-polish8');
  await page.waitForFunction(() => document.documentElement.dataset.avessoUi === '20261213-ilha1');
}

function isMobileViewport(page) {
  return (page.viewportSize()?.width ?? 0) < 821;
}

async function readThemeState(page) {
  return page.evaluate(() => {
    const link = document.querySelector('link[data-avesso-ui="poster-rockstar"]');
    return {
      acid: getComputedStyle(document.documentElement).getPropertyValue('--acid').trim(),
      datasetTheme: document.documentElement.dataset.avessoTheme || null,
      linkPresent: !!link,
      stored: window.localStorage.getItem('avesso-theme'),
      headerLabel: document.querySelector('.site-header [data-avesso-theme-toggle]')?.textContent.trim() || null,
      barLabel: document.querySelector('#desktop-command-bar [data-avesso-theme-toggle]')?.textContent.trim() || null,
      mobileLabel: document.querySelector('#avesso-mobile-more-sheet [data-avesso-theme-label]')?.textContent.trim() || null,
    };
  });
}

async function waitForAcid(page, acid) {
  await page.waitForFunction((expected) => getComputedStyle(document.documentElement).getPropertyValue('--acid').trim() === expected, acid);
}

const THEME_BY_ACID = { [GREEN]: 'verde', [PURPLE]: 'roxo', [NEON]: 'neon' };
async function pickThemeFromIsland(page, acid) {
  // A ilha abre no botão e a escolha é pelo nome do tema.
  await expect(page.locator('.avesso-theme-island')).toBeVisible();
  await page.locator(`[data-avesso-theme-option="${THEME_BY_ACID[acid]}"]`).click();
  await waitForAcid(page, acid);
}
async function clickHeaderToggleAndWaitFor(page, acid) {
  await page.locator('.site-header [data-avesso-theme-toggle]').click();
  await pickThemeFromIsland(page, acid);
}

async function waitForMobileThemeRow(page) {
  await page.locator('#avesso-mobile-more-sheet [data-avesso-theme-toggle]').waitFor({ state: 'attached', timeout: 10000 });
}

test('sem escolha salva, o padrão é verde (sem rockstar)', async ({ page }) => {
  await gotoHome(page);
  const mobile = isMobileViewport(page);
  if (mobile) await waitForMobileThemeRow(page);
  const state = await readThemeState(page);
  expect(state.acid).toBe(GREEN);
  expect(state.datasetTheme).toBeNull();
  expect(state.linkPresent).toBe(false);
  expect(state.headerLabel).toBe('tema: verde');
  // A barra desktop só existe em viewport >= 821px; a linha mobile só
  // existe em viewport <= 820px. Uma das duas é nula por desenho.
  expect(state.barLabel).toBe(mobile ? null : 'tema: verde');
  expect(state.mobileLabel).toBe(mobile ? 'tema: verde' : null);
});

test('clicar no botão do header ativa o roxo', async ({ page }) => {
  await gotoHome(page);
  const mobile = isMobileViewport(page);
  if (mobile) await waitForMobileThemeRow(page);
  await clickHeaderToggleAndWaitFor(page, PURPLE);
  const state = await readThemeState(page);
  expect(state.acid).toBe(PURPLE);
  expect(state.datasetTheme).toBe('poster-rockstar');
  expect(state.linkPresent).toBe(true);
  expect(state.stored).toBe('roxo');
  expect(state.headerLabel).toBe('tema: roxo');
  expect(state.barLabel).toBe(mobile ? null : 'tema: roxo');
  expect(state.mobileLabel).toBe(mobile ? 'tema: roxo' : null);
});

test('a escolha roxa persiste após recarregar', async ({ page }) => {
  await gotoHome(page);
  const mobile = isMobileViewport(page);
  if (mobile) await waitForMobileThemeRow(page);
  await clickHeaderToggleAndWaitFor(page, PURPLE);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoUi === '20261213-ilha1');
  // A folha do roxo é injetada pelo <head> de forma síncrona, mas o
  // arquivo carrega de forma assíncrona: esperar a aplicação real antes
  // de ler o estado, senão a leitura pode pegar o verde da base.
  await waitForAcid(page, PURPLE);
  if (mobile) await waitForMobileThemeRow(page);
  const state = await readThemeState(page);
  expect(state.acid).toBe(PURPLE);
  expect(state.datasetTheme).toBe('poster-rockstar');
  expect(state.linkPresent).toBe(true);
  expect(state.headerLabel).toBe('tema: roxo');
  expect(state.barLabel).toBe(mobile ? null : 'tema: roxo');
  expect(state.mobileLabel).toBe(mobile ? 'tema: roxo' : null);
});

test('o ciclo é verde → roxo → neon → verde e remove as folhas', async ({ page }) => {
  await gotoHome(page);
  const mobile = isMobileViewport(page);
  if (mobile) await waitForMobileThemeRow(page);
  await clickHeaderToggleAndWaitFor(page, PURPLE);
  await clickHeaderToggleAndWaitFor(page, NEON);
  let state = await readThemeState(page);
  expect(state.datasetTheme).toBe('tema-neon');
  expect(state.stored).toBe('neon');
  expect(state.headerLabel).toBe('tema: neon');
  await clickHeaderToggleAndWaitFor(page, GREEN);
  state = await readThemeState(page);
  expect(state.acid).toBe(GREEN);
  expect(state.datasetTheme).toBeNull();
  expect(state.linkPresent).toBe(false);
  expect(state.stored).toBe('verde');
  expect(state.headerLabel).toBe('tema: verde');
  expect(state.barLabel).toBe(mobile ? null : 'tema: verde');
  expect(state.mobileLabel).toBe(mobile ? 'tema: verde' : null);
});

test('o botão do header logado (desktop) ou a linha do menu (mobile) também alterna o tema', async ({ page }) => {
  await gotoHome(page);
  await page.evaluate(() => {
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
  });
  if (isMobileViewport(page)) {
    // No mobile o tema vive no menu "mais": abre o menu e clica na linha.
    const moreButton = page.locator('[data-mobile-more]');
    await expect(moreButton).toBeVisible();
    await moreButton.click();
    const themeRow = page.locator('#avesso-mobile-more-sheet [data-avesso-theme-toggle]');
    await expect(themeRow).toBeVisible();
    // A linha não fecha o menu ao clicar: o tema muda na hora, visível.
    await themeRow.click();
    await pickThemeFromIsland(page, PURPLE);
    const state = await readThemeState(page);
    expect(state.datasetTheme).toBe('poster-rockstar');
    expect(state.stored).toBe('roxo');
    expect(state.headerLabel).toBe('tema: roxo');
    expect(state.mobileLabel).toBe('tema: roxo');
    return;
  }
  const barToggle = page.locator('#desktop-command-bar [data-avesso-theme-toggle]');
  await expect(barToggle).toBeVisible();
  // Regressão do print de 2026-12-10: o último item da barra era
  // empurrado para fora e aparecia cortado. O botão de tema tem que
  // caber inteiro na barra, sem sobrepor o notificações, e o centro
  // dele tem que ser clicável (o próprio botão, não um vizinho).
  const boxes = await page.evaluate(() => {
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    const bar = document.querySelector('#desktop-command-bar');
    const toggle = document.querySelector('#desktop-command-bar [data-avesso-theme-toggle]');
    const notif = document.querySelector('#desktop-command-bar [data-desktop-notifications]');
    const b = rect(bar);
    const t = rect(toggle);
    const n = rect(notif);
    const cx = t.left + (t.right - t.left) / 2;
    const cy = t.top + (t.bottom - t.top) / 2;
    const hit = document.elementFromPoint(cx, cy);
    return {
      barOverflow: bar.scrollWidth - bar.clientWidth,
      toggleInsideBar: t.left >= b.left && t.right <= b.right,
      overlap: !(t.bottom <= n.top || n.bottom <= t.top || t.right <= n.left || n.right <= t.left),
      hitIsToggle: hit === toggle || toggle.contains(hit),
    };
  });
  expect(boxes.barOverflow).toBeLessThanOrEqual(1);
  expect(boxes.toggleInsideBar).toBe(true);
  expect(boxes.overlap).toBe(false);
  expect(boxes.hitIsToggle).toBe(true);
  await barToggle.click();
  await pickThemeFromIsland(page, PURPLE);
  const state = await readThemeState(page);
  expect(state.datasetTheme).toBe('poster-rockstar');
  expect(state.stored).toBe('roxo');
  expect(state.headerLabel).toBe('tema: roxo');
  expect(state.barLabel).toBe('tema: roxo');
});


test('a ilha mostra os nomes do mundo e fecha com Esc', async ({ page }) => {
  await gotoHome(page);
  await page.locator('.site-header [data-avesso-theme-toggle]').click();
  const island = page.locator('.avesso-theme-island');
  await expect(island).toBeVisible();
  await expect(island).toContainText('SISTEMA VIVO');
  await expect(island).toContainText('ARQUIVO MORTO');
  await expect(island).toContainText('ESTAÇÃO PIRATA');
  await expect(page.locator('[data-avesso-theme-option="verde"]')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(island).toHaveCount(0);
});
