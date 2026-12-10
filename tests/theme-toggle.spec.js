import { test, expect } from '@playwright/test';

// Regressão do flash de tema: o avesso-ui.js injetava o poster-rockstar.css
// de forma assíncrona (queueMicrotask + DOMContentLoaded), então o verde
// da base pintava primeiro e o roxo chegava milissegundos depois — sem
// nenhuma escolha do usuário. Agora a escolha vive em localStorage
// ('avesso-theme': 'verde' | 'roxo', padrão verde), o <head> aplica o
// roxo salvo de forma síncrona antes do primeiro quadro, e um botão no
// header [data-avesso-theme-toggle] alterna o tema.
// O roxo é só uma camada visual: nenhuma paleta foi alterada.
// (O botão do app-nav foi removido por decisão de produto em 9 Dec 2026:
// fica só o botão do header.)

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
});
