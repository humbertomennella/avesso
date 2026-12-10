// Barra BUSCAR.EXE clicável e maior (desktop).
//
// Antes: a barra do topo do feed (#desktop-command-bar / form
// .desktop-quick-search) só abria o diálogo de busca no submit
// (Enter ou o botão ↵) ou no Ctrl+K — clicar no input só dava foco
// nele. E ela era pequena: 36px de altura, fonte .56rem, min-width
// 240px (190px em telas de 821–1180px).
// Depois: o clique na barra abre o BUSCAR.EXE como o Ctrl+K, já com
// o texto digitado como consulta inicial e o foco no campo do diálogo;
// a barra cresceu (44px, fonte .68rem, base flex 460px / máx 600px).
// O Ctrl+K continua funcionando como antes; o comportamento da busca
// em si (resultados, filtros, navegação) não foi alterado.
//
// Requer staging configurado (ver FASE1-PREPARACAO.md):
//   AVESSO_STAGING_URL, AVESSO_STAGING_ANON_KEY, AVESSO_E2E_PASSWORD
// Sem essas variáveis o spec PULA (test.skip) — nunca quebra o job
// `verify` do pages.yml, que roda `npx playwright test` sem backend.
// Roda só no chromium (a barra desktop só existe em viewport >= 821px)
// e em modo serial: os 3 testes compartilham a conta criada no beforeAll.

import { test, expect } from '@playwright/test';
import {
  stagingConfig,
  installStagingRoutes,
  signupTestUser,
  uniqueRunId,
} from './helpers/staging.js';

const cfg = stagingConfig();
const RUN = uniqueRunId();
const PASSWORD = cfg.password;

const user = {
  handle: `e2e_busca_${RUN}`,
  displayName: 'E2E Busca',
  email: `avesso-e2e-busca-${RUN}@example.com`,
};

test.describe.configure({ mode: 'serial' });

test.describe('barra BUSCAR.EXE (staging)', () => {
  test.skip(!cfg.enabled, 'sem backend de staging configurado (AVESSO_STAGING_URL / AVESSO_STAGING_ANON_KEY)');
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'teste da barra desktop roda só no chromium',
  );
  test.setTimeout(120_000);

  let ctx;
  let page;

  test.beforeAll(async ({ browser }) => {
    ctx = await browser.newContext();
    await installStagingRoutes(ctx, cfg);
    page = await ctx.newPage();
    await signupTestUser(page, { ...user, password: PASSWORD });
    await page.locator('#desktop-command-bar').waitFor({ state: 'visible', timeout: 20000 });
    await page.locator('#desktop-quick-search-input').waitFor({ state: 'visible', timeout: 10000 });
  });

  test.afterAll(async () => {
    await ctx?.close();
  });

  test('a barra é visível e maior que antes', async () => {
    const bar = page.locator('.desktop-quick-search');
    await expect(bar).toBeVisible();
    const box = await bar.boundingBox();
    expect(box, 'barra precisa ter caixa mensurável').toBeTruthy();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(400);
    const fontSize = await page.locator('#desktop-quick-search-input').evaluate(
      (el) => parseFloat(getComputedStyle(el).fontSize),
    );
    expect(fontSize).toBeGreaterThanOrEqual(10);
  });

  test('clicar na barra abre o BUSCAR.EXE com foco no campo', async () => {
    await page.locator('#desktop-quick-search-input').click();
    const dialog = page.locator('#avesso-discovery-dialog');
    await expect(dialog).toHaveAttribute('open', '', { timeout: 10000 });
    await expect(page.locator('#global-search-input')).toBeFocused({ timeout: 5000 });
    await expect(page.locator('.discovery-head')).toContainText('BUSCAR.EXE');
  });

  test('Ctrl+K continua abrindo a busca', async () => {
    // Fecha o diálogo aberto pelo teste anterior e reabre pelo atalho.
    await page.keyboard.press('Escape');
    await expect(page.locator('#avesso-discovery-dialog')).not.toHaveAttribute('open', '', { timeout: 10000 });
    await page.keyboard.press('Control+k');
    await expect(page.locator('#avesso-discovery-dialog')).toHaveAttribute('open', '', { timeout: 10000 });
    await expect(page.locator('#global-search-input')).toBeFocused({ timeout: 5000 });
  });
});
