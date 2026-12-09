// Fase 1.2 — Estados honestos do feed (staging).
//
// Dois estados que o feed precisa distinguir:
//   vazio  -> "nada por aqui ainda"
//   erro   -> "o feed falhou, tente de novo" + botão de retry
//
// Antes do fix 1.2, o erro de query só aparecia na linha pequena de
// #feed-status (e, se um load anterior tinha escondido essa linha,
// nem isso), e a #feed-list ficava em branco. O estado vazio já
// existia em renderFeed, com outro texto.
//
// Requer o mesmo staging do core-loop (ver FASE1-PREPARACAO.md) e
// pula sem ele. Roda só no chromium, em modo serial. O usuário é
// novo a cada execução (aba "enviado" vazia por construção).
//
// Como o erro é simulado:
//   - HTTP 500 na rota feed_attention: prova o caminho de erro
//     retornado ({ data, error } do PostgREST).
//   - Abort da rota (fetch rejeitado): prova o try/catch em volta do
//     await da query em loadFeed — sem ele, o throw trava o loadFeed e
//     a tela fica presa em "carregando..." (mesma classe de buraco do
//     botão de auth da Fase 0.1).
// A rota de falha é registrada com page.route (precedência sobre o
// rewrite de contexto do helper) e removida com page.unroute antes
// do retry.

import { test, expect } from '@playwright/test';
import {
  stagingConfig,
  installStagingRoutes,
  signupTestUser,
  uniqueRunId,
} from './helpers/staging.js';

const cfg = stagingConfig();
const RUN = uniqueRunId();

const user = {
  handle: `e2e_f_${RUN}`,
  displayName: 'E2E Feed',
  email: `avesso-e2e-feed-${RUN}@example.com`,
};

const FEED_ROUTE = '**/rest/v1/feed_attention*';

test.describe.configure({ mode: 'serial' });

test.describe('estados honestos do feed (staging)', () => {
  test.skip(!cfg.enabled, 'sem backend de staging configurado (AVESSO_STAGING_URL / AVESSO_STAGING_ANON_KEY)');
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'estados do feed rodam só no chromium',
  );
  test.setTimeout(120_000);

  let ctx;
  let page;

  test.beforeAll(async ({ browser }) => {
    ctx = await browser.newContext();
    await installStagingRoutes(ctx, cfg);
    page = await ctx.newPage();
    await signupTestUser(page, { ...user, password: cfg.password });
  });

  test.afterAll(async () => {
    await ctx?.close();
  });

  test('aba enviado vazia mostra "nada por aqui ainda"', async () => {
    await page.locator('[data-app-tab="sent"]').click();
    const empty = page.locator('#feed-list [data-feed-empty]');
    await expect(empty).toBeVisible({ timeout: 15000 });
    await expect(empty).toContainText('nada por aqui ainda');
  });

  test('erro 500 na query do feed mostra o erro e o retry volta', async () => {
    await page.route(FEED_ROUTE, (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'falha simulada no teste' }),
      }),
    );
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#app-view:not(.hidden)').waitFor({ state: 'visible', timeout: 20000 });

    const errorCard = page.locator('#feed-list [data-feed-error]');
    await expect(errorCard).toBeVisible({ timeout: 15000 });
    await expect(errorCard).toContainText('o feed falhou, tente de novo');
    await expect(page.locator('[data-feed-retry]')).toBeVisible();

    await page.unroute(FEED_ROUTE);
    await page.locator('[data-feed-retry]').click();
    await expect(page.locator('#feed-list [data-feed-error]')).toHaveCount(0, {
      timeout: 15000,
    });
  });

  test('falha de rede (fetch rejeitado) também mostra o erro, não trava o feed', async () => {
    await page.route(FEED_ROUTE, (route) => route.abort('failed'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#app-view:not(.hidden)').waitFor({ state: 'visible', timeout: 20000 });

    const errorCard = page.locator('#feed-list [data-feed-error]');
    await expect(errorCard).toBeVisible({ timeout: 15000 });
    await expect(errorCard).toContainText('o feed falhou, tente de novo');

    await page.unroute(FEED_ROUTE);
    await page.locator('[data-feed-retry]').click();
    await expect(page.locator('#feed-list [data-feed-error]')).toHaveCount(0, {
      timeout: 15000,
    });
  });
});
