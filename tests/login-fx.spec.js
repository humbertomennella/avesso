import { test, expect } from '@playwright/test';

// Efeito de login: glitch + construção da tela.
// O login recém-feito mostra primeiro um glitch (~1,2s) e depois a tela
// logada se monta em sequência (~1,8s); ao recarregar já logado roda o
// efeito completo também, igual ao login. O estado observável vive em
// documentElement.dataset.loginFx ('glitch' | 'build' | 'done') e no
// rastro dataset.loginFxTrail ('glitch>build>done'), para o teste esperar
// o fim sem depender de timing de animação.
//
// Os testes simulam o login na camada de rede, sem criar conta de verdade
// e sem tocar no Supabase: um stub de window.fetch instalado via
// page.addInitScript responde ao password grant com uma sessão falsa e
// devolve um perfil falso para /rest/v1/profiles (mesmo padrão do
// tests/auth-error.spec.js — o page.route do Playwright 1.55.0 não
// intercepta fetch cross-origin no WebKit). O JWT falso tem exp em 2100
// para o cliente aceitar a sessão sem tentar refresh.

const TEST_USER_ID = '00000000-0000-0000-0000-000000000001';

function fakeJwt() {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = b64({ alg: 'HS256', typ: 'JWT' });
  const payload = b64({
    sub: TEST_USER_ID,
    email: 'teste@avesso.local',
    aud: 'authenticated',
    role: 'authenticated',
    exp: 4102444800,
    iat: 1700000000,
  });
  return `${header}.${payload}.assinatura-falsa`;
}

async function stubLoginSuccess(page) {
  await page.addInitScript(({ userId, token }) => {
    const realFetch = window.fetch.bind(window);
    // Objeto único, não array: o app busca o perfil com .single(), e o
    // PostgREST devolve um objeto (Accept: application/vnd.pgrst.object+json).
    // O postgrest-js 1.21.4 só desempacota array para .maybeSingle(); com
    // .single() um array chegaria como array e data.handle seria undefined.
    const profile = {
      id: userId,
      handle: 'teste',
      display_name: 'Teste',
      avatar_url: null,
      app_wallpaper: 'cidade-56k',
      profile_wallpaper: 'cidade-56k',
      onboarding_completed_at: '2026-06-01T00:00:00.000Z',
      onboarding_version: 1,
    };
    window.fetch = (input, init) => {
      const url = String(typeof input === 'string' ? input : input.url);
      if (url.includes('/auth/v1/token') && url.includes('grant_type=password')) {
        return Promise.resolve(new Response(JSON.stringify({
          access_token: token,
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: 4102444800,
          refresh_token: 'refresh-falso',
          user: { id: userId, email: 'teste@avesso.local' },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      if (url.includes('/rest/v1/profiles')) {
        return Promise.resolve(new Response(JSON.stringify(profile), {
          status: 200, headers: { 'Content-Type': 'application/json' },
        }));
      }
      if (url.includes('/rest/v1/')) {
        return Promise.resolve(new Response('[]', {
          status: 200, headers: { 'Content-Type': 'application/json' },
        }));
      }
      return realFetch(input, init);
    };
  }, { userId: TEST_USER_ID, token: fakeJwt() });
}

async function loginWithStub(page) {
  await stubLoginSuccess(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoPolish === '20261003-polish8');
  await page.locator('.site-header [data-open-auth]').click();
  await expect(page.locator('#auth-dialog')).toBeVisible();
  await page.locator('#auth-form input[name="email"]').fill('teste@avesso.local');
  await page.locator('#auth-form input[name="password"]').fill('senha-segura-123');
  await page.locator('#auth-submit').click();
}

async function waitLoginFxDone(page) {
  await page.waitForFunction(() => document.documentElement.dataset.loginFx === 'done', null, { timeout: 15000 });
  return page.evaluate(() => document.documentElement.dataset.loginFxTrail || '');
}

test('login: glitch e construção aparecem e o app fica utilizável', async ({ page }) => {
  await loginWithStub(page);
  const trail = await waitLoginFxDone(page);
  expect(trail).toContain('glitch');
  expect(trail).toContain('build');
  await expect(page.locator('#app-view')).toBeVisible();
  await expect(page.locator('#nav-handle')).toHaveText('@teste');
  await expect(page.locator('#avesso-login-glitch')).toHaveCount(0);
});

test('recarregar logado: glitch e construção, igual ao login', async ({ page }) => {
  await loginWithStub(page);
  await waitLoginFxDone(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  // Anti-flash de boot: a tela inicial não aparece antes do efeito.
  await expect(page.locator('#marketing-view')).toBeHidden();
  await expect(page.locator('.site-header')).toBeHidden();
  const trail = await waitLoginFxDone(page);
  expect(trail).toContain('glitch');
  expect(trail).toContain('build');
  await expect(page.locator('#app-view')).toBeVisible();
  await expect(page.locator('#nav-handle')).toHaveText('@teste');
});
