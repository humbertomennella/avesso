import { test, expect } from '@playwright/test';

// Regressão do botão CAOS (10 Dec 2026): ativar o CAOS era o único modo
// gated por confirm() nativo em saveWorldMode (app.js). Em automação o
// confirm() é dispensado automaticamente e retorna false — o clique "não
// fazia nada", sem toast nem erro. O mesmo sintoma pode atingir humanos
// quando o navegador suprime diálogos repetidos. A confirmação agora vive
// num diálogo do próprio AVESSO (#chaos-confirm-dialog), com o mesmo
// texto de antes; o CAOS continua exigindo escolha explícita.
//
// Os testes usam sessão + Supabase falsos (stub de fetch + localStorage),
// sem conta de verdade e sem tocar no Supabase — mesmo padrão do
// tests/auth-error.spec.js.

const FAKE_USER_ID = '11111111-1111-4111-8111-111111111111';

// O boot do app (esm.sh + Supabase) pode ser lento com a máquina
// carregada no CI; 30s não bastam para boot + fluxo do perfil.
test.setTimeout(60000);

async function installWorldStub(page) {
  await page.addInitScript(({ userId }) => {
    // Registra qualquer chamada ao confirm() nativo: a regressão é voltar a usá-lo.
    window.__confirmCalls = [];
    window.confirm = (...args) => {
      window.__confirmCalls.push(String(args[0] || ''));
      return false;
    };
    // Sessão falsa no formato do supabase-js v2 (lida de localStorage por getSession()).
    const session = {
      access_token: 'fake-access-token',
      token_type: 'bearer',
      expires_in: 3600 * 24 * 7,
      expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 7,
      refresh_token: 'fake-refresh-token',
      user: {
        id: userId,
        email: 'caos@teste.local',
        aud: 'authenticated',
        role: 'authenticated',
        created_at: '2026-12-10T00:00:00.000Z',
      },
    };
    window.localStorage.setItem('sb-uibhdikfgjnzljhuflxx-auth-token', JSON.stringify(session));
    const PROFILE = {
      id: userId,
      handle: 'caos-teste',
      display_name: 'Caos Teste',
      status_message: 'testando o caos',
      bio: '',
      avatar_url: null,
      presence_mode: 'online',
      onboarding_version: 1,
      onboarding_completed_at: '2026-12-10T00:00:00.000Z',
      profile_wallpaper: 'cidade-56k',
      app_wallpaper: 'cidade-56k',
      listening_visible: false,
      chat_listening_visible: true,
      ai_browser_context_visible: false,
      corner_music_url: null,
      corner_music_enabled: false,
      now_playing_title: null,
      now_playing_artist: null,
      now_playing_source: null,
      now_playing_url: null,
      now_playing_updated_at: null,
      now_playing_manual: false,
      created_at: '2026-12-10T00:00:00.000Z',
      updated_at: '2026-12-10T00:00:00.000Z',
    };
    let prefs = {
      user_id: userId,
      participation_mode: 'world',
      allow_post_interference: false,
      allow_profile_interference: false,
      allow_character_visits: true,
    };
    window.__worldCalls = [];
    const realFetch = window.fetch.bind(window);
    const json = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    window.fetch = (input, init = {}) => {
      const url = String(typeof input === 'string' ? input : input.url);
      const method = String(init.method || 'GET').toUpperCase();
      const host = 'uibhdikfgjnzljhuflxx.supabase.co';
      if (url.includes(`${host}/auth/v1/`)) {
        if (url.includes('/auth/v1/user')) return Promise.resolve(json(session.user));
        if (url.includes('/auth/v1/token')) return Promise.resolve(json(session));
        return realFetch(input, init);
      }
      if (url.includes(`${host}/functions/v1/world-character`)) {
        return Promise.resolve(json({ skipped: true }));
      }
      if (!url.includes(`${host}/rest/v1/`)) return realFetch(input, init);
      const table = url.split('/rest/v1/')[1].split('?')[0];
      // postgrest-js passa os headers como instância de Headers (não objeto
      // plano): ler via .get() ou a detecção de .single()/.maybeSingle()
      // falha e o app recebe array onde espera objeto.
      const headers = init.headers;
      let accept = '';
      if (headers) {
        accept =
          typeof headers.get === 'function'
            ? headers.get('Accept') || ''
            : headers.Accept || headers.accept || '';
      }
      const wantsObject = accept.includes('vnd.pgrst.object+json');
      // postgrest-js pede objeto único em .single()/.maybeSingle().
      const asObject = (row) => (wantsObject ? row : [row]);
      if (table === 'profiles') {
        return Promise.resolve(json(asObject(PROFILE)));
      }
      if (table === 'user_world_preferences') {
        if (method === 'GET') return Promise.resolve(json(asObject({ ...prefs })));
        let body = {};
        try {
          body = JSON.parse(String(init.body || '{}'));
        } catch {}
        const row = Array.isArray(body) ? body[0] || {} : body;
        prefs = { ...prefs, ...row, user_id: userId };
        window.__worldCalls.push({ method, table, body: { ...prefs } });
        return Promise.resolve(json(asObject({ ...prefs })));
      }
      if (method === 'GET') return Promise.resolve(json(wantsObject ? {} : []));
      let body = {};
      try {
        body = JSON.parse(String(init.body || '{}'));
      } catch {}
      return Promise.resolve(json(wantsObject ? body : [body]));
    };
  }, { userId: FAKE_USER_ID });
}

async function ensureWorldButtonsVisible(page) {
  // No desktop, o seletor de mundo vive dentro do painel de ajustes; no
  // mobile (PR C), vive na aba "ajustes" do Canto — "editar meu Canto"
  // abre essa aba (body.mobile-ux-profile-edit-open marca o estado).
  // O painel pode fechar num re-render, então garantir que está aberto
  // antes de cada clique — nunca assumir.
  const isDesktopViewport = (page.viewportSize()?.width ?? 0) >= 821;
  const panel = page.locator('#desktop-profile-settings-panel');
  if (isDesktopViewport && await panel.count()) {
    if (!(await panel.isVisible())) {
      await page.locator('[data-desktop-profile-settings]').click();
      await expect(panel).toBeVisible({ timeout: 15000 });
    }
  }
  const editBtn = page.locator('.mobile-ux-profile-edit');
  if (!isDesktopViewport && await editBtn.count()) {
    const open = await page.evaluate(() => document.body.classList.contains('mobile-ux-profile-edit-open'));
    if (!open) {
      await editBtn.click();
      await page.waitForFunction(() => document.body.classList.contains('mobile-ux-profile-edit-open'), null, { timeout: 15000 });
    }
  }
  await page.waitForSelector('[data-world-mode="chaos"]', { state: 'visible', timeout: 15000 });
}

async function gotoProfile(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#nav-handle')).toHaveText('@caos-teste', { timeout: 20000 });
  await page.locator('[data-app-tab="profile"]').click();
  await page.waitForSelector('[data-world-mode="chaos"]', { state: 'attached', timeout: 15000 });
  // Esperar o enhancement de desktop terminar (ele move o seletor para o
  // painel de ajustes). Sem layout, é mobile e não há nada para esperar.
  const layout = page.locator('#desktop-profile-layout');
  await layout.waitFor({ state: 'attached', timeout: 8000 }).catch(() => {});
  await ensureWorldButtonsVisible(page);
}

async function dialogOpen(page) {
  return page.evaluate(() => document.querySelector('#chaos-confirm-dialog')?.open === true);
}

async function confirmCalls(page) {
  return page.evaluate(() => window.__confirmCalls || []);
}

async function worldCalls(page) {
  return page.evaluate(() => window.__worldCalls || []);
}

test('CAOS abre o diálogo do AVESSO e cancelar mantém o MUNDO', async ({ page }) => {
  await installWorldStub(page);
  await gotoProfile(page);
  await expect(page.locator('#profile-world-status')).toContainText('MUNDO');
  expect(await dialogOpen(page)).toBe(false);
  expect(await confirmCalls(page)).toHaveLength(0);

  await ensureWorldButtonsVisible(page);
  await page.locator('[data-world-mode="chaos"]').click();
  await expect.poll(() => dialogOpen(page)).toBe(true);
  await expect(page.locator('#chaos-confirm-dialog')).toContainText('Ativar o CAOS?');
  expect(await confirmCalls(page)).toHaveLength(0);

  await page.locator('[data-chaos-cancel]').click();
  await expect.poll(() => dialogOpen(page)).toBe(false);
  await expect(page.locator('[data-world-mode="chaos"]')).not.toHaveClass(/active/);
  await expect(page.locator('#profile-world-status')).toContainText('MUNDO');
  expect(await worldCalls(page)).toHaveLength(0);
});

test('confirmar no diálogo ativa o CAOS sem confirm() nativo', async ({ page }) => {
  await installWorldStub(page);
  await gotoProfile(page);

  await ensureWorldButtonsVisible(page);
  await page.locator('[data-world-mode="chaos"]').click();
  await expect.poll(() => dialogOpen(page)).toBe(true);
  await page.locator('[data-chaos-confirm]').click();
  await expect.poll(() => dialogOpen(page)).toBe(false);

  await expect(page.locator('[data-world-mode="chaos"]')).toHaveClass(/active/);
  await expect(page.locator('#profile-world-status')).toContainText('CAOS');
  const calls = await worldCalls(page);
  expect(calls.some((c) => c.body?.participation_mode === 'chaos')).toBe(true);
  expect(await confirmCalls(page)).toHaveLength(0);
});

test('OBSERVADOR continua salvando direto, sem diálogo', async ({ page }) => {
  await installWorldStub(page);
  await gotoProfile(page);

  await ensureWorldButtonsVisible(page);
  await page.locator('[data-world-mode="observer"]').click();
  await expect(page.locator('[data-world-mode="observer"]')).toHaveClass(/active/);
  await expect(page.locator('#profile-world-status')).toContainText('OBSERVADOR');
  expect(await dialogOpen(page)).toBe(false);
  expect(await confirmCalls(page)).toHaveLength(0);
});
