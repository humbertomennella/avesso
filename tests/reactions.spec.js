import { test, expect } from '@playwright/test';

// NOTA: este spec não importa 'node:*' no topo. O loader do Playwright
// 1.55.0 neste repo (sem package.json) quebra specs com import estático
// de builtins do Node ("require is not defined in ES module scope"); o
// import dinâmico dentro do teste funciona (verificado localmente).

// Regressão das reações do feed (tour de interação, 10 Dec 2026, como @avesso):
// reagir a um post mostrava o toast "A reação teve uma reação adversa.",
// nenhum contador somava e o destaque sumia ao recarregar.
//
// Causa raiz: o CHECK post_reactions_reaction_check (migration
// 20261001014500) aceitava 7 valores que a UI nunca enviou e rejeitava 6
// dos 8 ids de ACID_REACTIONS (app.js). O upsert de toggleReaction morria
// com check_violation (23514). As 2 reações testadas no tour
// ('infelizmente gostei' e 'isso prestou') estão entre as 6 rejeitadas.
//
// O fix é a migration 20261210090000_reacoes_check_alinhado_ui.sql, que
// alinha o CHECK com a UI. Os testes abaixo provam os dois lados:
//   1. contrato UI <-> banco: todo id de ACID_REACTIONS precisa ser aceito
//      pelo CHECK efetivo (última definição nas migrations, em ordem).
//   2. fluxo com backend stubado: reagir soma o contador, persiste após
//      reload, trocar/remove funciona; e, com o backend devolvendo o erro
//      23514 do banco antigo, o sintoma do tour aparece (toast + revert).
//
// Os testes de fluxo usam sessão + Supabase falsos (stub de fetch +
// localStorage), sem conta de verdade e sem tocar no Supabase — mesmo
// padrão do tests/world-mode.spec.js. As reações do stub vivem no
// localStorage, então o reload do teste 2 lê o que o teste gravou.

const ROOT = process.cwd();

async function readContractInputs() {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf-8');
  const migrationsDir = path.join(ROOT, 'supabase', 'migrations');
  return { fs, path, appJs, migrationsDir };
}

function uiReactionIds(appJs) {
  const block = appJs.match(/const ACID_REACTIONS=\[([\s\S]*?)\n\];/);
  if (!block) throw new Error('ACID_REACTIONS não encontrado em app.js');
  return [...block[1].matchAll(/\['([a-z0-9_]+)',/g)].map((m) => m[1]);
}

function effectiveDbReactionIds(fs, path, migrationsDir) {
  // Última definição do CHECK nomeado vence; sem ela, vale o CHECK inline
  // do CREATE TABLE original. Arquivos em ordem de aplicação (nome).
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  const named = /post_reactions_reaction_check[\s\S]{0,200}?check\s*\(reaction in \(([^)]*)\)\)/g;
  const inline = /create table if not exists public\.post_reactions \([\s\S]*?check \(reaction in \(([^)]*)\)\)/g;
  let effective = null;
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    for (const m of sql.matchAll(named)) {
      effective = [...m[1].matchAll(/'([a-z0-9_]+)'/g)].map((x) => x[1]);
    }
    if (effective === null) {
      for (const m of sql.matchAll(inline)) {
        effective = [...m[1].matchAll(/'([a-z0-9_]+)'/g)].map((x) => x[1]);
      }
    }
  }
  if (!effective) throw new Error('CHECK de post_reactions não encontrado nas migrations');
  return effective;
}

test('contrato: toda reação da UI é aceita pelo CHECK do banco', async () => {
  const { fs, path, appJs, migrationsDir } = await readContractInputs();
  const ui = uiReactionIds(appJs).sort();
  const db = effectiveDbReactionIds(fs, path, migrationsDir).sort();
  expect(ui).toHaveLength(8);
  expect(db).toEqual(ui);
});

const FAKE_USER_ID = '11111111-1111-4111-8111-111111111111';
const AUTHOR_ID = '22222222-2222-4222-8222-222222222222';
const POST_ID = '33333333-3333-4333-8333-333333333333';

// O boot do app (esm.sh + Supabase) pode ser lento com a máquina
// carregada no CI; 30s não bastam para boot + fluxo do feed.
test.setTimeout(60000);

async function installReactionsStub(page) {
  await page.addInitScript(({ userId, authorId, postId }) => {
    window.__e2eReactionCheckFail = false;
    window.__e2eReactionCalls = [];
    const session = {
      access_token: 'fake-access-token',
      token_type: 'bearer',
      expires_in: 3600 * 24 * 7,
      expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 7,
      refresh_token: 'fake-refresh-token',
      user: {
        id: userId,
        email: 'reacoes@teste.local',
        aud: 'authenticated',
        role: 'authenticated',
        created_at: '2026-12-10T00:00:00.000Z',
      },
    };
    window.localStorage.setItem('sb-uibhdikfgjnzljhuflxx-auth-token', JSON.stringify(session));
    const PROFILE = {
      id: userId,
      handle: 'reacoes-teste',
      display_name: 'Reações Teste',
      status_message: '',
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
    const POST = {
      id: postId,
      author_id: authorId,
      author_name: 'Beertof Coelho',
      author_handle: 'beertofcoelho',
      author_avatar_url: null,
      recipient_id: null,
      recipient_name: null,
      body: 'post de teste do e2e de reações',
      image_url: null,
      media_url: null,
      media_kind: null,
      visibility: 'publico',
      response_count: 0,
      reshare_post_id: null,
      reshare_photo_id: null,
      reshare_author_id: null,
      reshare_author_handle: null,
      reshare_photo_storage_path: null,
      created_at: new Date().toISOString(),
    };
    let prefs = {
      user_id: userId,
      participation_mode: 'world',
      allow_post_interference: false,
      allow_profile_interference: false,
      allow_character_visits: true,
    };
    const STORE_KEY = '__e2e_post_reactions';
    const readRows = () => {
      try {
        return JSON.parse(window.localStorage.getItem(STORE_KEY) || '[]');
      } catch {
        return [];
      }
    };
    const writeRows = (rows) => window.localStorage.setItem(STORE_KEY, JSON.stringify(rows));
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
      if (url.includes(`${host}/functions/v1/`)) {
        return Promise.resolve(json({ skipped: true }));
      }
      if (!url.includes(`${host}/rest/v1/`)) return realFetch(input, init);
      const table = url.split('/rest/v1/')[1].split('?')[0];
      const headers = init.headers;
      let accept = '';
      if (headers) {
        accept =
          typeof headers.get === 'function'
            ? headers.get('Accept') || ''
            : headers.Accept || headers.accept || '';
      }
      const wantsObject = accept.includes('vnd.pgrst.object+json');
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
        return Promise.resolve(json(asObject({ ...prefs })));
      }
      if (table === 'feed_attention') {
        return Promise.resolve(json([POST]));
      }
      if (table === 'post_reactions') {
        if (method === 'GET') return Promise.resolve(json(readRows()));
        if (method === 'POST') {
          let body = {};
          try {
            body = JSON.parse(String(init.body || '{}'));
          } catch {}
          const row = Array.isArray(body) ? body[0] || {} : body;
          window.__e2eReactionCalls.push({ method, table, body: row });
          // Simula o banco antigo (CHECK pré-fix): o upsert morre com 23514.
          if (window.__e2eReactionCheckFail) {
            return Promise.resolve(
              json(
                {
                  code: '23514',
                  message:
                    'new row for relation "post_reactions" violates check constraint "post_reactions_reaction_check"',
                  details: null,
                  hint: null,
                },
                400,
              ),
            );
          }
          const rows = readRows().filter(
            (r) => !(r.post_id === row.post_id && r.user_id === row.user_id),
          );
          const saved = {
            post_id: row.post_id,
            user_id: row.user_id,
            reaction: row.reaction,
            created_at: new Date().toISOString(),
          };
          rows.push(saved);
          writeRows(rows);
          return Promise.resolve(json([saved], 201));
        }
        if (method === 'DELETE') {
          const params = new URL(url).searchParams;
          const post = params.get('post_id')?.replace(/^eq\./, '');
          const user = params.get('user_id')?.replace(/^eq\./, '');
          writeRows(readRows().filter((r) => !(r.post_id === post && r.user_id === user)));
          window.__e2eReactionCalls.push({ method, table, body: { post_id: post, user_id: user } });
          return Promise.resolve(json([]));
        }
      }
      if (method === 'GET') return Promise.resolve(json(wantsObject ? {} : []));
      let body = {};
      try {
        body = JSON.parse(String(init.body || '{}'));
      } catch {}
      return Promise.resolve(json(wantsObject ? body : [body]));
    };
  }, { userId: FAKE_USER_ID, authorId: AUTHOR_ID, postId: POST_ID });
}

async function gotoFeed(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#nav-handle')).toHaveText('@reacoes-teste', { timeout: 20000 });
  await expect(page.locator(`[data-post-card="${POST_ID}"]`)).toBeVisible({ timeout: 20000 });
}

async function openTray(page) {
  // No mobile (<=820px) a bandeja só aparece ao clicar no atalho; no
  // desktop o trigger fica display:none (mobile.css: "No desktop o atalho
  // novo não substitui a grade tradicional") e a grade de reações já
  // está visível — não há bandeja para abrir.
  const trigger = page.locator(`[data-reaction-toggle="${POST_ID}"]`);
  if (await trigger.isVisible()) {
    await trigger.click();
    await expect(page.locator(`[data-post-card="${POST_ID}"] .reaction-shell`)).toHaveClass(/open/);
  }
}

function reactionButton(page, reaction) {
  return page.locator(`[data-react-post="${POST_ID}"][data-reaction="${reaction}"]`);
}

test.describe('reações do feed (stub)', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'reações com stub rodam só no chromium',
  );

  test('reagir soma o contador, persiste após reload e pode ser removida', async ({ page }) => {
    await installReactionsStub(page);
    await gotoFeed(page);
    await openTray(page);

    // 'infelizmente gostei' é uma das 6 que o CHECK antigo rejeitava.
    await reactionButton(page, 'infelizmente_gostei').click();
    await expect(reactionButton(page, 'infelizmente_gostei')).toHaveClass(/active/);
    await expect(reactionButton(page, 'infelizmente_gostei').locator('b')).toHaveText('1');
    await expect(page.locator(`[data-post-card="${POST_ID}"] .reaction-trigger`)).toContainText(
      'infelizmente gostei',
    );
    const calls = await page.evaluate(() => window.__e2eReactionCalls || []);
    expect(calls.some((c) => c.method === 'POST' && c.body?.reaction === 'infelizmente_gostei')).toBe(
      true,
    );

    await page.reload({ waitUntil: 'domcontentloaded' });
    await gotoFeed(page);
    await expect(reactionButton(page, 'infelizmente_gostei')).toHaveClass(/active/);
    await expect(reactionButton(page, 'infelizmente_gostei').locator('b')).toHaveText('1');
    await expect(page.locator('#toast')).not.toContainText('reação adversa');

    await openTray(page);
    await reactionButton(page, 'infelizmente_gostei').click();
    await expect(reactionButton(page, 'infelizmente_gostei')).not.toHaveClass(/active/);
    await expect(reactionButton(page, 'infelizmente_gostei').locator('b')).toHaveCount(0);
  });

  test('trocar a reação move o voto em vez de somar outro', async ({ page }) => {
    await installReactionsStub(page);
    await gotoFeed(page);
    await openTray(page);
    await reactionButton(page, 'isso_prestou').click();
    await expect(reactionButton(page, 'isso_prestou')).toHaveClass(/active/);
    await openTray(page);
    await reactionButton(page, 'pane_mas_gostei').click();
    await expect(reactionButton(page, 'pane_mas_gostei')).toHaveClass(/active/);
    await expect(reactionButton(page, 'isso_prestou')).not.toHaveClass(/active/);
    await expect(reactionButton(page, 'pane_mas_gostei').locator('b')).toHaveText('1');
    await expect(reactionButton(page, 'isso_prestou').locator('b')).toHaveCount(0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await gotoFeed(page);
    await expect(reactionButton(page, 'pane_mas_gostei')).toHaveClass(/active/);
    await expect(reactionButton(page, 'pane_mas_gostei').locator('b')).toHaveText('1');
  });

  test('banco rejeitando (23514) mostra o toast do tour e desfaz o otimismo', async ({ page }) => {
    await installReactionsStub(page);
    await gotoFeed(page);
    await page.evaluate(() => {
      window.__e2eReactionCheckFail = true;
    });
    await openTray(page);
    await reactionButton(page, 'infelizmente_gostei').click();
    await expect(page.locator('#toast')).toContainText('A reação teve uma reação adversa.');
    await expect(reactionButton(page, 'infelizmente_gostei')).not.toHaveClass(/active/);
    await expect(reactionButton(page, 'infelizmente_gostei').locator('b')).toHaveCount(0);
  });
});
