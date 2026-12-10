import { test, expect } from '@playwright/test';

// Regressão do flash de tema: o avesso-ui.js injetava o poster-rockstar.css
// de forma assíncrona (queueMicrotask + DOMContentLoaded), então o verde
// da base pintava primeiro e o roxo chegava milissegundos depois — sem
// nenhuma escolha do usuário. Agora a escolha vive em localStorage
// ('avesso-theme': 'verde' | 'roxo', padrão verde), o <head> aplica o
// roxo salvo de forma síncrona antes do primeiro quadro, e dois botões
// [data-avesso-theme-toggle] (header e app-nav) alternam o tema.
// O roxo é só uma camada visual: nenhuma paleta foi alterada.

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
      linkDisabled: link ? link.disabled : null,
      stored: window.localStorage.getItem('avesso-theme'),
      headerLabel: document.querySelector('.site-header [data-avesso-theme-toggle]')?.textContent.trim() || null,
      navLabel: document.querySelector('.app-nav [data-avesso-theme-toggle]')?.textContent.trim() || null,
    };
  });
}

async function clickHeaderToggleAndWaitFor(page, acid) {
  await page.locator('.site-header [data-avesso-theme-toggle]').click();
  await page.waitForFunction((expected) => getComputedStyle(document.documentElement).getPropertyValue('--acid').trim() === expected, acid);
}

test('sem escolha salva, o padrão é verde (sem rockstar habilitado)', async ({ page }) => {
  await gotoHome(page);
  const state = await readThemeState(page);
  expect(state.acid).toBe(GREEN);
  expect(state.datasetTheme).toBeNull();
  expect(state.linkPresent).toBe(false);
  expect(state.linkDisabled).toBeNull();
  expect(state.headerLabel).toBe('tema: verde');
  expect(state.navLabel).toBe('tema: verde');
});

test('clicar no botão do header ativa o roxo nos dois botões', async ({ page }) => {
  await gotoHome(page);
  await clickHeaderToggleAndWaitFor(page, PURPLE);
  const state = await readThemeState(page);
  expect(state.acid).toBe(PURPLE);
  expect(state.datasetTheme).toBe('poster-rockstar');
  expect(state.linkPresent).toBe(true);
  expect(state.linkDisabled).toBe(false);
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
  const state = await readThemeState(page);
  expect(state.acid).toBe(PURPLE);
  expect(state.datasetTheme).toBe('poster-rockstar');
  expect(state.linkPresent).toBe(true);
  expect(state.linkDisabled).toBe(false);
  expect(state.headerLabel).toBe('tema: roxo');
});

test('clicar de novo volta ao verde e mantém o link só desabilitado', async ({ page }) => {
  await gotoHome(page);
  await clickHeaderToggleAndWaitFor(page, PURPLE);
  await clickHeaderToggleAndWaitFor(page, GREEN);
  const state = await readThemeState(page);
  expect(state.acid).toBe(GREEN);
  expect(state.datasetTheme).toBeNull();
  expect(state.linkPresent).toBe(true);
  expect(state.linkDisabled).toBe(true);
  expect(state.stored).toBe('verde');
  expect(state.headerLabel).toBe('tema: verde');
  expect(state.navLabel).toBe('tema: verde');
});

test('o botão do app-nav também alterna o tema', async ({ page }) => {
  await gotoHome(page);
  await page.evaluate(() => {
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
  });
  await page.locator('.app-nav [data-avesso-theme-toggle]').click();
  await page.waitForFunction((expected) => getComputedStyle(document.documentElement).getPropertyValue('--acid').trim() === expected, PURPLE);
  const state = await readThemeState(page);
  expect(state.datasetTheme).toBe('poster-rockstar');
  expect(state.stored).toBe('roxo');
  expect(state.headerLabel).toBe('tema: roxo');
  expect(state.navLabel).toBe('tema: roxo');
});
