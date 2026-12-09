// Helpers do E2E de staging do AVESSO (Fase 1).
//
// O app aponta fixo para o Supabase de PRODUÇÃO (config.js hardcodes
// SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY e não há override de ambiente).
// Para testar o loop real sem tocar no código de produção, este helper
// reescreve as requisições em nível de rede (Playwright route):
// tudo que iria para o host de produção vai para o host de staging,
// com a chave publicável de staging no header `apikey`.
// Nenhum arquivo de produção é alterado por este helper.
//
// Limites conhecidos (ver FASE1-PREPARACAO.md):
// - O Realtime (websocket) NÃO é interceptável por page.route: o teste
//   não depende de realtime e usa reload para ver conteúdo novo.
// - As Edge Functions não existem no staging: as chamadas retornam 404
//   e o app já trata isso com try/catch nos pontos que importam.
//
// Uso: importar em specs de staging e chamar installStagingRoutes()
// ANTES do primeiro page.goto(). As specs devem pular (test.skip)
// quando stagingConfig().enabled for false, para não quebrar o job
// `verify` do pages.yml, que roda `npx playwright test` sem backend.

export const PROD_SUPABASE_HOST = 'uibhdikfgjnzljhuflxx.supabase.co';
// Chave publicável (anon) de produção, já pública no repo (config.js).
// Serve só para identificar o header Authorization que o supabase-js
// envia sem sessão, e trocá-lo pela chave de staging.
export const PROD_PUBLISHABLE_KEY = 'sb_publishable_nME0uwUxx1egQflDxtjGoA_j4MIDb7h';

export function stagingConfig() {
  const url = (process.env.AVESSO_STAGING_URL || '').trim();
  const anonKey = (process.env.AVESSO_STAGING_ANON_KEY || '').trim();
  const password = (process.env.AVESSO_E2E_PASSWORD || '').trim();
  let host = '';
  try {
    host = url ? new URL(url).host : '';
  } catch {
    host = '';
  }
  return {
    url,
    host,
    anonKey,
    // Senha das contas descartáveis de teste. Em CI vem do secret
    // AVESSO_E2E_PASSWORD; localmente, sem o env, usa o fallback
    // documentado (contas de staging, sem valor real).
    password: password || 'E2eAvesso!2026',
    enabled: Boolean(url && host && anonKey),
  };
}

export function uniqueRunId() {
  return Date.now().toString(36).slice(-6);
}

function isSessionJwt(authorization) {
  // JWT real de usuário: "Bearer eyJ..." (3 partes). A chave publicável
  // (sb_publishable_...) não é JWT e deve ser trocada pela de staging.
  return /^Bearer eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization || '');
}

// Reescreve as chamadas ao Supabase de produção para o de staging.
// Registrar no CONTEXTO, antes do primeiro goto. A rota de realtime
// (abort) é registrada DEPOIS, porque o Playwright casa rotas na ordem
// inversa de registro — o abort precisa ganhar do rewrite.
export async function installStagingRoutes(context, cfg) {
  await context.route(`**/${PROD_SUPABASE_HOST}/**`, async (route) => {
    const req = route.request();
    const url = req.url().replace(PROD_SUPABASE_HOST, cfg.host);
    const headers = { ...req.headers(), apikey: cfg.anonKey };
    const authorization = req.headers()['authorization'];
    if (authorization && !isSessionJwt(authorization)) {
      headers['authorization'] = `Bearer ${cfg.anonKey}`;
    }
    await route.continue({ url, headers });
  });
  // O handshake do Realtime é HTTP e pode ser abortado; o cliente
  // supabase-js trata a desconexão sem quebrar o app. Sem isso, o
  // navegador abriria um websocket no Realtime de PRODUÇÃO.
  await context.route('**/realtime/v1/**', (route) => route.abort('failed'));
}

export async function dismissOnboarding(page) {
  const dialog = page.locator('#avesso-onboarding-dialog');
  try {
    await dialog.waitFor({ state: 'visible', timeout: 3000 });
  } catch {
    return; // sem onboarding (já concluído) — segue o teste
  }
  const skip = page.locator('[data-onboarding-skip]');
  if (await skip.count()) {
    await skip.click();
    try {
      await dialog.waitFor({ state: 'hidden', timeout: 8000 });
      return;
    } catch {
      // o skip não fechou (ex.: update de perfil falhou) — tenta "mais tarde"
    }
  }
  const later = page.locator('[data-onboarding-later]');
  if (await later.count()) await later.click();
}

// Cadastra um usuário de teste pela UI e entra no app.
// Exige confirmação de e-mail DESLIGADA no projeto de staging:
// com ela ligada, o signUp retorna sem sessão e o app mostra
// "Confira seu e-mail..." — o teste falha com essa mensagem literal.
export async function signupTestUser(page, { handle, displayName, email, password }) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.locator('.site-header [data-open-auth]').click();
  await expectDialogVisible(page);
  await page.locator('[data-auth-mode="signup"]').click();
  await page.locator('#signup-fields').waitFor({ state: 'visible' });
  await page.locator('#auth-form input[name="display_name"]').fill(displayName);
  await page.locator('#auth-form input[name="handle"]').fill(handle);
  await page.locator('#auth-form input[name="email"]').fill(email);
  await page.locator('#auth-password').fill(password);
  await page.locator('#auth-submit').click();
  try {
    await page.locator('#app-view:not(.hidden)').waitFor({ state: 'visible', timeout: 20000 });
  } catch {
    const message = (await page.locator('#auth-message').textContent()) || '(sem mensagem)';
    throw new Error(
      `cadastro no staging falhou para @${handle} (${email}): "${message.trim()}". ` +
        `Se a mensagem for "Confira seu e-mail", desligue a confirmação de e-mail no projeto de staging. ` +
        `Se for "cadastros desativados", verifique site_settings.login_settings.registration_enabled no staging.`,
    );
  }
  await dismissOnboarding(page);
  const navHandle = await page.locator('#nav-handle').textContent();
  if (!navHandle || !navHandle.includes(handle)) {
    throw new Error(`login ok, mas o Canto não mostra @${handle} (nav-handle: "${navHandle}")`);
  }
  return { handle, displayName, email };
}

async function expectDialogVisible(page) {
  await page.locator('#auth-dialog').waitFor({ state: 'visible', timeout: 8000 });
}
