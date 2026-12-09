import { test, expect } from '@playwright/test';

// Regressão do botão de autenticação travado:
// se a chamada ao Supabase falha com exceção (em vez de devolver {error}),
// o botão precisa voltar a ficar habilitado, com o rótulo original, e o
// diálogo precisa mostrar um erro legível — nunca ficar parado em
// "conversando com os computadores...".
//
// Os testes simulam a falha na camada de rede (route abort / resposta
// malformada), sem criar conta de verdade e sem tocar no Supabase.

const SUPABASE_AUTH = '**/uibhdikfgjnzljhuflxx.supabase.co/auth/v1/**';
const SERVER_ERROR = 'Não consegui falar com o servidor de autenticação';

async function openSignupForm(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  // Garante que o app.js terminou de avaliar (a importação do Supabase é
  // o trecho lento) antes de clicar: sem isso o clique cai antes de o
  // handler de abertura do diálogo existir.
  await page.waitForFunction(() => document.documentElement.dataset.avessoPolish === '20261003-polish8');
  await page.locator('.site-header [data-open-auth]').click();
  await expect(page.locator('#auth-dialog')).toBeVisible();
  await page.locator('[data-auth-mode="signup"]').click();
  await expect(page.locator('[data-auth-mode="signup"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#signup-fields')).toBeVisible();
  await page.locator('#auth-form input[name="display_name"]').fill('Teste Erro');
  await page.locator('#auth-form input[name="handle"]').fill('teste_erro');
  await page.locator('#auth-form input[name="email"]').fill('teste@avesso.local');
  await page.locator('#auth-form input[name="password"]').fill('senha-segura-123');
}

test('cadastro: resposta malformada do Supabase reabilita o botão e mostra erro', async ({ page }) => {
  await openSignupForm(page);
  // 200 com corpo "null" faz o cliente do Supabase lançar TypeError
  // (Cannot read properties of null) dentro do await — o caminho exato
  // que travava o botão antes da correção.
  await page.route('**/uibhdikfgjnzljhuflxx.supabase.co/auth/v1/signup**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }),
  );
  await page.locator('#auth-submit').click();
  await expect(page.locator('#auth-submit')).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('#auth-submit')).toContainText(/criar meu canto/i);
  await expect(page.locator('#auth-message')).toContainText(SERVER_ERROR, { timeout: 15000 });
  await expect(page.locator('#auth-message')).toBeVisible();
  await expect(page.locator('#auth-dialog')).toBeVisible();
});

test('cadastro: falha de rede mostra erro em português e libera nova tentativa', async ({ page }) => {
  await openSignupForm(page);
  await page.route(SUPABASE_AUTH, (route) => route.abort('failed'));
  await page.locator('#auth-submit').click();
  await expect(page.locator('#auth-submit')).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('#auth-submit')).toContainText(/criar meu canto/i);
  await expect(page.locator('#auth-message')).toContainText(SERVER_ERROR, { timeout: 15000 });
  await expect(page.locator('#auth-message')).not.toContainText('Failed to fetch');
  await expect(page.locator('#auth-dialog')).toBeVisible();
});

test('login: falha de rede mostra erro em português e libera nova tentativa', async ({ page }) => {
  await openSignupForm(page);
  await page.locator('[data-auth-mode="login"]').click();
  await page.locator('#auth-form input[name="email"]').fill('teste@avesso.local');
  await page.locator('#auth-form input[name="password"]').fill('senha-segura-123');
  await page.route(SUPABASE_AUTH, (route) => route.abort('failed'));
  await page.locator('#auth-submit').click();
  await expect(page.locator('#auth-submit')).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('#auth-submit')).toContainText(/entrar no AVESSO/i);
  await expect(page.locator('#auth-message')).toContainText(SERVER_ERROR, { timeout: 15000 });
  await expect(page.locator('#auth-message')).not.toContainText('Failed to fetch');
  await expect(page.locator('#auth-dialog')).toBeVisible();
});

test('reenvio de confirmação: falha de rede reabilita o botão e mostra erro', async ({ page }) => {
  await openSignupForm(page);
  // Resposta vazia (sem sessão) leva ao caminho "Confira seu e-mail",
  // que revela o botão de reenvio — sem criar conta de verdade.
  await page.route('**/uibhdikfgjnzljhuflxx.supabase.co/auth/v1/signup**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  );
  await page.locator('#auth-submit').click();
  await expect(page.locator('#resend-confirmation')).toBeVisible({ timeout: 15000 });
  await page.route('**/uibhdikfgjnzljhuflxx.supabase.co/auth/v1/resend**', (route) => route.abort('failed'));
  await page.locator('#resend-confirmation').click();
  await expect(page.locator('#resend-confirmation')).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('#resend-confirmation')).toContainText(/reenviar confirmação/i);
  await expect(page.locator('#auth-message')).toContainText(SERVER_ERROR, { timeout: 15000 });
});
