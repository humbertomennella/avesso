import { test, expect } from '@playwright/test';

// Regressão do flash de tema: o avesso-ui.js injetava o poster-rockstar.css
// de forma assíncrona (queueMicrotask + DOMContentLoaded), então o verde
// da base pintava primeiro e o roxo chegava milissegundos depois — sem
// nenhuma escolha do usuário. Agora a escolha vive em localStorage
// ('avesso-theme': 'verde' | 'roxo', padrão verde), o <head> aplica o
// roxo salvo de forma síncrona antes do primeiro quadro, e dois botões
// [data-avesso-theme-toggle] (header e app-nav) alternam o tema.
// O roxo é só uma camada visual: nenhuma paleta foi alterada.
// O botão do app-nav vive em fluxo normal, logo acima de "desconectar":
// a versão anterior era absolute com bottom:46px e o sair caía sobre ela
// e interceptava o clique (CI #68). O teste do nav verifica as caixas.

const GREEN = '#d8ff3e';
const PURPLE = '#ff2dbd';

// Cada teste nasce com um contexto novo (localStorage vazio); não é
// preciso limpar a escolha antes do goto — e limpar no reload apagaria
// a persistência que o teste de recarregar precisa preservar.
async function gotoHome(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoPolish === '20261003-polish8');
  await page.waitForFunction(() => document.documentElement.dataset.avessoUi === '20261003-ui2');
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
      navLabel: document.querySelector('.app-nav [data-avesso-theme-toggle]')?.textContent.trim() || null,
    };
  });
}

async function waitForAcid(page, acid) {
  await page.waitForFunction((expected) => getComputedStyle(document.documentElement).getPropertyValue('--acid').trim() === expected, acid);
}

async function clickHeaderToggleAndWaitFor(page, acid) {
  await page.locator('.site-header [data-avesso-theme-toggle]').click();
  await waitForAcid(page, acid);
}

test('sem escolha salva, o padrão é verde (sem rockstar)', async ({ page }) => {
  await gotoHome(page);
  const state = await readThemeState(page);
  expect(state.acid).toBe(GREEN);
  expect(state.datasetTheme).toBeNull();
  expect(state.linkPresent).toBe(false);
  expect(state.headerLabel).toBe('tema: verde');
  expect(state.navLabel).toBe('tema: verde');
});

test('clicar no botão do header ativa o roxo', async ({ page }) => {
  await gotoHome(page);
  await clickHeaderToggleAndWaitFor(page, PURPLE);
  const state = await readThemeState(page);
  expect(state.acid).toBe(PURPLE);
  expect(state.datasetTheme).toBe('poster-rockstar');
  expect(state.linkPresent).toBe(true);
  expect(state.stored).toBe('roxo');
  expect(state.headerLabel).toBe('tema: roxo');
  expect(state.navLabel).toBe('tema: roxo');
});

test('a escolha roxa persiste após recarregar', async ({ page }) => {
  await gotoHome(page);
  await clickHeaderToggleAndWaitFor(page, PURPLE);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoUi === '20261003-ui2');
  // A folha do roxo é injetada pelo <head> de forma síncrona, mas o
  // arquivo carrega de forma assíncrona: esperar a aplicação real antes
  // de ler o estado, senão a leitura pode pegar o verde da base.
  await waitForAcid(page, PURPLE);
  const state = await readThemeState(page);
  expect(state.acid).toBe(PURPLE);
  expect(state.datasetTheme).toBe('poster-rockstar');
  expect(state.linkPresent).toBe(true);
  expect(state.headerLabel).toBe('tema: roxo');
  expect(state.navLabel).toBe('tema: roxo');
});

test('clicar de novo volta ao verde e remove a folha roxa', async ({ page }) => {
  await gotoHome(page);
  await clickHeaderToggleAndWaitFor(page, PURPLE);
  await clickHeaderToggleAndWaitFor(page, GREEN);
  const state = await readThemeState(page);
  expect(state.acid).toBe(GREEN);
  expect(state.datasetTheme).toBeNull();
  expect(state.linkPresent).toBe(false);
  expect(state.stored).toBe('verde');
  expect(state.headerLabel).toBe('tema: verde');
  expect(state.navLabel).toBe('tema: verde');
});

test('o botão do app-nav também alterna o tema e não é coberto pelo sair', async ({ page }) => {
  await gotoHome(page);
  await page.evaluate(() => {
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
  });
  const navToggle = page.locator('.app-nav [data-avesso-theme-toggle]');
  // No mobile o botão do nav não existe por desenho (o nav vira barra
  // inferior e o sair some); só a ausência dele é verificada.
  if ((page.viewportSize()?.width ?? 0) < 761) {
    await expect(navToggle).toBeHidden();
    return;
  }
  await expect(navToggle).toBeVisible();
  // Regressão do CI #68: o sair cobria o botão de tema e interceptava o
  // clique. As caixas não podem se sobrepor, e o elemento no centro do
  // botão tem que ser o próprio botão.
  const boxes = await page.evaluate(() => {
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    const toggle = document.querySelector('.app-nav [data-avesso-theme-toggle]');
    const logout = document.querySelector('#logout');
    const t = rect(toggle);
    const l = rect(logout);
    const cx = t.left + (t.right - t.left) / 2;
    const cy = t.top + (t.bottom - t.top) / 2;
    const hit = document.elementFromPoint(cx, cy);
    return {
      overlap: !(t.bottom <= l.top || l.bottom <= t.top || t.right <= l.left || l.right <= t.left),
      hitIsToggle: hit === toggle || toggle.contains(hit),
    };
  });
  expect(boxes.overlap).toBe(false);
  expect(boxes.hitIsToggle).toBe(true);
  await navToggle.click();
  await waitForAcid(page, PURPLE);
  const state = await readThemeState(page);
  expect(state.datasetTheme).toBe('poster-rockstar');
  expect(state.stored).toBe('roxo');
  expect(state.headerLabel).toBe('tema: roxo');
  expect(state.navLabel).toBe('tema: roxo');
});
