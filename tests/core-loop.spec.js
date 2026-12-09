// Fase 1.1 — Teste E2E do loop principal do AVESSO no Supabase de staging.
//
// Loop: cadastro → post dirigido público → resposta → feed mostra.
//
// Requer staging configurado (ver FASE1-PREPARACAO.md):
//   AVESSO_STAGING_URL, AVESSO_STAGING_ANON_KEY, AVESSO_E2E_PASSWORD
// Sem essas variáveis o spec PULA (test.skip) — nunca quebra o job
// `verify` do pages.yml, que roda `npx playwright test` sem backend.
// Roda só no chromium (skip nos outros projetos) e em modo serial:
// os 3 testes compartilham as 2 contas criadas no beforeAll.
//
// O que este spec NÃO cobre (de propósito):
// - Realtime: o websocket não é interceptável por page.route; o teste
//   usa reload para ver conteúdo novo. Realtime continua sendo verificado
//   manualmente no checklist 0.3.
// - Post privado ("só nós dois"): posts privados NÃO entram na view
//   feed_attention (só visibility='publico'); a visibilidade privada é
//   verificada manualmente no checklist 0.3. Aqui o post dirigido é
//   PÚBLICO (visibilidade padrão quando dirigido, exceto se o usuário
//   mudar para privado).
// - Moderação, mercado, emblemas, saldo: fora da Fase 1.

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

const userA = {
  handle: `e2e_a_${RUN}`,
  displayName: 'E2E A',
  email: `avesso-e2e-a-${RUN}@example.com`,
};
const userB = {
  handle: `e2e_b_${RUN}`,
  displayName: 'E2E B',
  email: `avesso-e2e-b-${RUN}@example.com`,
};

// Texto único por execução: prova que o post visto é o desta execução,
// não um resto de outra rodada no staging.
const POST_TEXT = `TESTE E2E FASE 1 — post dirigido público ${RUN} — alguém aí precisa de atenção?`;
const REPLY_TEXT = `TESTE E2E FASE 1 — resposta de B ${RUN} — estou aqui, pode falar.`;

test.describe.configure({ mode: 'serial' });

test.describe('loop principal do AVESSO (staging)', () => {
  test.skip(!cfg.enabled, 'sem backend de staging configurado (AVESSO_STAGING_URL / AVESSO_STAGING_ANON_KEY)');
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'E2E de staging roda só no chromium',
  );
  test.setTimeout(120_000);

  let ctxA;
  let ctxB;
  let pageA;
  let pageB;

  test.beforeAll(async ({ browser }) => {
    ctxA = await browser.newContext();
    ctxB = await browser.newContext();
    await installStagingRoutes(ctxA, cfg);
    await installStagingRoutes(ctxB, cfg);
    pageA = await ctxA.newPage();
    pageB = await ctxB.newPage();
    await signupTestUser(pageA, { ...userA, password: PASSWORD });
    await signupTestUser(pageB, { ...userB, password: PASSWORD });
  });

  test.afterAll(async () => {
    await ctxA?.close();
    await ctxB?.close();
  });

  test('A publica post dirigido público para B e B vê no feed', async () => {
    // A: compositor → alvo pessoa → busca B pelo @ → publica.
    await pageA.locator('#post-target').selectOption('person');
    await pageA.locator('#recipient-search').fill(userB.handle);
    const result = pageA.locator('#recipient-results [data-user]').first();
    await expect(result).toBeVisible({ timeout: 10000 });
    await result.click();
    await expect(pageA.locator('#recipient-search')).toHaveValue(new RegExp(userB.handle));
    // Visibilidade fica em "público" (padrão quando dirigido).
    await expect(pageA.locator('#post-visibility')).toHaveValue('publico');
    await pageA.locator('#post-body').fill(POST_TEXT);
    await pageA.locator('#publish-post').click();

    const cardA = pageA.locator('[data-post-card]', { hasText: POST_TEXT });
    await expect(cardA).toBeVisible({ timeout: 15000 });
    await expect(cardA).toContainText(userB.displayName);

    // B: recarrega (sem depender de realtime) e vê o post de A.
    await pageB.reload({ waitUntil: 'domcontentloaded' });
    await pageB.locator('#app-view:not(.hidden)').waitFor({ state: 'visible', timeout: 20000 });
    const cardB = pageB.locator('[data-post-card]', { hasText: POST_TEXT });
    await expect(cardB).toBeVisible({ timeout: 15000 });
    await expect(cardB).toContainText(userA.displayName);
  });

  test('B responde e A vê a resposta com a contagem', async () => {
    const cardB = pageB.locator('[data-post-card]', { hasText: POST_TEXT });
    await expect(cardB).toBeVisible({ timeout: 15000 });
    const postId = await cardB.getAttribute('data-post-card');
    expect(postId, 'post precisa ter id no data-post-card').toBeTruthy();

    await cardB.locator('[data-reply-toggle]').click();
    const box = pageB.locator(`[data-reply-box="${postId}"]`);
    await expect(box).toBeVisible();
    await box.locator('textarea').fill(REPLY_TEXT);
    await pageB.locator(`[data-reply-send="${postId}"]`).click();
    await expect(cardB.locator('.conversation-item', { hasText: REPLY_TEXT })).toBeVisible({
      timeout: 15000,
    });

    // A recarrega e vê a resposta vinculada + "1 resposta" no meta.
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageA.locator('#app-view:not(.hidden)').waitFor({ state: 'visible', timeout: 20000 });
    const cardA = pageA.locator('[data-post-card]', { hasText: POST_TEXT });
    await expect(cardA).toBeVisible({ timeout: 15000 });
    await expect(cardA.locator('.conversation-item', { hasText: REPLY_TEXT })).toBeVisible();
    await expect(cardA).toContainText('1 resposta');
  });

  test('abas filtram: sem-resposta esconde o post respondido; enviado mostra só os próprios', async () => {
    // A, aba "sem resposta": o post respondido some (response_count = 1).
    await pageA.locator('[data-app-tab="quiet"]').click();
    await expect(
      pageA.locator('[data-post-card]', { hasText: POST_TEXT }),
    ).toHaveCount(0, { timeout: 15000 });

    // A, aba "enviado": o post de A está lá.
    await pageA.locator('[data-app-tab="sent"]').click();
    await expect(
      pageA.locator('[data-post-card]', { hasText: POST_TEXT }),
    ).toBeVisible({ timeout: 15000 });

    // B, aba "enviado": B ainda não postou nada — estado vazio honesto
    // (o texto exato vem do fix 1.2; aqui basta o estado vazio existir,
    // sem acoplar este teste ao texto).
    await pageB.locator('[data-app-tab="sent"]').click();
    await expect(pageB.locator('#feed-list .feed-status')).toBeVisible({ timeout: 15000 });
    await expect(pageB.locator('[data-post-card]')).toHaveCount(0);
  });
});
