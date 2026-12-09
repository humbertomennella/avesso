import { test, expect } from '@playwright/test';

// Regressão do botão de autenticação travado:
// se a chamada ao Supabase falha com exceção (em vez de devolver {error}),
// o botão precisa voltar a ficar habilitado, com o rótulo original, e o
// diálogo precisa mostrar um erro legível — nunca ficar parado em
// "conversando com os computadores...".
//
// Os testes simulam a falha na camada de rede, sem criar conta de verdade
// e sem tocar no Supabase. A simulação é feita com um stub de window.fetch
// instalado via page.addInitScript antes do carregamento da página —
// o page.route do Playwright 1.55.0 não intercepta fetch()/XHR
// cross-origin no WebKit (ver workspace/avesso-webkit/WEBKIT-INVESTIGACAO.md),
// então, no WebKit, a rota nunca disparava e os testes batiam no Supabase
// de verdade. O supabase-js captura o fetch global em createClient
// (resolveFetch usa o fetch global quando existe), então o stub é visto
// pelo cliente em todos os motores.

const SERVER_ERROR = 'Não consegui falar com o servidor de autenticação';

// Instala o stub de fetch antes do goto: o app.js avalia e cria o cliente
// Supabase no carregamento da página. Tudo que não for /auth/v1/ é
// repassado para o fetch real.
async function stubAuthFailure(page, behavior) {
  await page.addInitScript((behavior) => {
    const realFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = String(typeof input === 'string' ? input : input.url);
      if (!url.includes('/auth/v1/')) return realFetch(input, init);
      if (behavior === 'network-failure') {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      if (behavior === 'malformed-signup' && url.includes('/auth/v1/signup')) {
        return Promise.resolve(new Response('null', {
          status: 200, headers: { 'Content-Type': 'application/json' },
        }));
      }
      if (behavior === 'empty-signup' && url.includes('/auth/v1/signup')) {
        return Promise.resolve(new Response('{}', {
          status: 200, headers: { 'Content-Type': 'application/json' },
        }));
      }
      if (behavior === 'resend-flow') {
        if (url.includes('/auth/v1/signup')) {
          return Promise.resolve(new Response('{}', {
            status: 200, headers: { 'Content-Type': 'application/json' },
          }));
        }
        if (url.includes('/auth/v1/resend')) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
      }
      return realFetch(input, init);
    };
  }, behavior);
}

async function openSignupForm(page, behavior) {
  await stubAuthFailure(page, behavior);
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
  await openSignupForm(page, 'malformed-signup');
  // 200 com corpo "null" faz o cliente do Supabase lançar TypeError
  // (Cannot read properties of null) dentro do await — o caminho exato
  // que travava o botão antes da correção.
  await page.locator('#auth-submit').click();
  await expect(page.locator('#auth-submit')).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('#auth-submit')).toContainText(/criar meu canto/i);
  await expect(page.locator('#auth-message')).toContainText(SERVER_ERROR, { timeout: 15000 });
  await expect(page.locator('#auth-message')).toBeVisible();
  await expect(page.locator('#auth-dialog')).toBeVisible();
});

test('cadastro: falha de rede mostra erro em português e libera nova tentativa', async ({ page }) => {
  await openSignupForm(page, 'network-failure');
  await page.locator('#auth-submit').click();
  await expect(page.locator('#auth-submit')).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('#auth-submit')).toContainText(/criar meu canto/i);
  await expect(page.locator('#auth-message')).toContainText(SERVER_ERROR, { timeout: 15000 });
  await expect(page.locator('#auth-message')).not.toContainText('Failed to fetch');
  await expect(page.locator('#auth-dialog')).toBeVisible();
});

test('login: falha de rede mostra erro em português e libera nova tentativa', async ({ page }) => {
  await openSignupForm(page, 'network-failure');
  await page.locator('[data-auth-mode="login"]').click();
  await page.locator('#auth-form input[name="email"]').fill('teste@avesso.local');
  await page.locator('#auth-form input[name="password"]').fill('senha-segura-123');
  await page.locator('#auth-submit').click();
  await expect(page.locator('#auth-submit')).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('#auth-submit')).toContainText(/entrar no AVESSO/i);
  await expect(page.locator('#auth-message')).toContainText(SERVER_ERROR, { timeout: 15000 });
  await expect(page.locator('#auth-message')).not.toContainText('Failed to fetch');
  await expect(page.locator('#auth-dialog')).toBeVisible();
});

test('reenvio de confirmação: falha de rede reabilita o botão e mostra erro', async ({ page }) => {
  await openSignupForm(page, 'resend-flow');
  // Resposta vazia (sem sessão) leva ao caminho "Confira seu e-mail",
  // que revela o botão de reenvio — sem criar conta de verdade.
  await page.locator('#auth-submit').click();
  await expect(page.locator('#resend-confirmation')).toBeVisible({ timeout: 15000 });
  await page.locator('#resend-confirmation').click();
  await expect(page.locator('#resend-confirmation')).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('#resend-confirmation')).toContainText(/reenviar confirmação/i);
  await expect(page.locator('#auth-message')).toContainText(SERVER_ERROR, { timeout: 15000 });
});
