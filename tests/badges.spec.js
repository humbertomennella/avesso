import { test, expect } from '@playwright/test';

// Catálogo de 100 emblemas (adotado 10 Dec 2026, PR dos emblemas):
// migration 20261210180000_emblemas_catalogo_100_auto.sql semeia os 100
// emblemas em `badges` + `avesso_item_catalog`, cria `avesso_grant_badge`
// (security definer, idempotente) e `avesso_evaluate_badges`, o log de
// histórico de modos (`avesso_mode_history`, exceção documentada à regra
// "sem tabelas novas" — #80–#86 precisam do modo vigente no tempo),
// triggers de avaliação e backfill.
//
// NOTA: este spec não importa 'node:*' no topo. O loader do Playwright
// 1.55.0 neste repo (sem package.json) quebra specs com import estático
// de builtins do Node ("require is not defined in ES module scope"); o
// import dinâmico dentro do teste funciona (mesmo padrão de
// tests/reactions.spec.js).

const ROOT = process.cwd();
const MIGRATION = 'supabase/migrations/20261210180000_emblemas_catalogo_100_auto.sql';

const EXPECTED_RARITIES = { common: 17, uncommon: 32, rare: 30, epic: 16, event: 5 };
const GLYPH_BY_RARITY = { common: '◆', uncommon: '◇', rare: '★', epic: '✦', event: '✧' };
const ORIGINAL_FOUR = ['primeira_dobra', 'presenca_real', 'voz_da_praca', 'cumplice_de_verdade'];

async function readMigration() {
  const fs = await import('node:fs');
  const path = await import('node:path');
  return fs.readFileSync(path.join(ROOT, MIGRATION), 'utf-8');
}

const unescapeSql = (s) => s.replace(/''/g, "'");

function parseBadgesSeed(sql) {
  const block = sql.match(
    /insert into public\.badges \(slug,name,description,image_path,active\)\nvalues\n([\s\S]*?)\non conflict \(slug\)/,
  );
  if (!block) throw new Error('seed de badges não encontrado na migration');
  return [...block[1].matchAll(/\('([a-z0-9_-]+)','((?:[^']|'')*)','((?:[^']|'')*)','([^']*)',true\)/g)].map(
    (m) => ({
      slug: m[1],
      name: unescapeSql(m[2]),
      description: unescapeSql(m[3]),
      image_path: m[4],
    }),
  );
}

function parseCatalogSeed(sql) {
  const block = sql.match(
    /from \(values\n([\s\S]*?)\) as s\(slug,rarity,adopted_number,criteria,glyph,rule\)/,
  );
  if (!block) throw new Error('seed do catálogo não encontrado na migration');
  return [...block[1].matchAll(/\('([a-z0-9_-]+)','([a-z]+)',(\d+),'((?:[^']|'')*)','(.)','([a-z0-9_]+)'\)/g)].map(
    (m) => ({
      slug: m[1],
      rarity: m[2],
      adopted_number: Number(m[3]),
      criteria: unescapeSql(m[4]),
      glyph: m[5],
      rule: m[6],
    }),
  );
}

async function readCatalog() {
  const sql = await readMigration();
  return { sql, badges: parseBadgesSeed(sql), catalog: parseCatalogSeed(sql) };
}

test('contrato: seed tem exatamente os 100 emblemas adotados, sem duplicata', async () => {
  const { badges, catalog } = await readCatalog();
  expect(badges).toHaveLength(100);
  expect(catalog).toHaveLength(100);
  expect(new Set(badges.map((b) => b.slug)).size).toBe(100);
  expect(new Set(catalog.map((c) => c.slug)).size).toBe(100);
  expect([...catalog.map((c) => c.adopted_number)].sort((a, b) => a - b)).toEqual(
    Array.from({ length: 100 }, (_, i) => i + 1),
  );
  for (const b of badges) {
    expect(b.slug).toMatch(/^[a-z0-9_-]{2,50}$/);
    expect(b.name.length).toBeGreaterThanOrEqual(2);
    expect(b.name.length).toBeLessThanOrEqual(60);
    expect(b.description.length).toBeGreaterThan(0);
  }
  expect(catalog.map((c) => c.slug).sort()).toEqual(badges.map((b) => b.slug).sort());
});

test('contrato: raridades corrigidas 17/32/30/16/5 e glifo por raridade', async () => {
  const { catalog } = await readCatalog();
  const counts = {};
  for (const c of catalog) {
    counts[c.rarity] = (counts[c.rarity] || 0) + 1;
    expect(c.glyph).toBe(GLYPH_BY_RARITY[c.rarity]);
    expect(c.criteria.length).toBeGreaterThan(0);
    expect(c.rule.length).toBeGreaterThan(0);
  }
  expect(counts).toEqual(EXPECTED_RARITIES);
});

test('contrato: 76 artes PNG + 24 placeholders; os 4 originais têm arte nova', async () => {
  const { badges, catalog } = await readCatalog();
  const bySlug = Object.fromEntries(catalog.map((c) => [c.slug, c]));
  const png = badges.filter((b) => /^assets\/badges\/[a-z0-9_-]+\.png$/.test(b.image_path));
  const placeholder = badges.filter((b) => b.image_path === 'assets/avesso-app-icon.svg');
  expect(png).toHaveLength(76);
  expect(placeholder).toHaveLength(24);
  // Os 24 placeholders são exatamente #25–#48 (grade ainda não gerada).
  expect(placeholder.map((b) => bySlug[b.slug].adopted_number).sort((a, b) => a - b)).toEqual(
    Array.from({ length: 24 }, (_, i) => i + 25),
  );
  for (const slug of ORIGINAL_FOUR) {
    const row = badges.find((b) => b.slug === slug);
    expect(row).toBeDefined();
    expect(row.image_path).toBe(`assets/badges/${slug}.png`);
  }
  // Os 4 originais são ATUALIZADOS pelo upsert, nunca inseridos duas vezes:
  // cada slug aparece uma só vez no seed de badges.
  for (const slug of ORIGINAL_FOUR) {
    expect(badges.filter((b) => b.slug === slug)).toHaveLength(1);
  }
});

test('contrato: funções, log de modos e settings presentes; #1 desabilitado por padrão', async () => {
  const { sql } = await readCatalog();
  expect(sql).toContain('create or replace function public.avesso_grant_badge');
  expect(sql).toContain('create or replace function public.avesso_evaluate_badges');
  expect(sql).toContain('security definer');
  expect(sql).toContain('create table if not exists public.avesso_mode_history');
  expect(sql).toContain('avesso_badges_on_mode_change');
  expect(sql).toContain("values ('global', null, null, null)");
  expect(sql).toContain('beta_cutoff');
});

test('contrato: regras que não disparam estão desabilitadas, não alteradas', async () => {
  const { sql, catalog } = await readCatalog();
  const bySlug = Object.fromEntries(catalog.map((c) => [c.slug, c]));
  // #36 como escrito (>2000 chars); o limite de 420 do compositor o torna
  // inalcançável por post — documentado no cabeçalho da migration.
  expect(sql).toContain('char_length(p.body) > 2000');
  // #17 (tag de desabafo) e #95 (log de instabilidade) não existem como
  // dados: regras marcadas disabled e sem concessão no avaliador.
  expect(bySlug.primeiro_relato.rule).toBe('disabled_no_tag');
  expect(bySlug.abalo_sismico.rule).toBe('disabled_no_instability_log');
  expect(sql).not.toContain("avesso_grant_badge(p_user_id,'primeiro_relato'");
  expect(sql).not.toContain("avesso_grant_badge(p_user_id,'abalo_sismico'");
  // #23 e #24 existem como regra (só não disparam até as personas existirem).
  expect(bySlug.conselho_do_velho_chico.rule).toBe('reply_from_velho_chico');
  expect(bySlug.audiencia_com_a_maquina.rule).toBe('reply_from_sistema');
  // #100 é avaliado POR ÚLTIMO: a última concessão do avaliador é a dele.
  const grants = [...sql.matchAll(/avesso_grant_badge\(p_user_id,'([a-z0-9_-]+)'/g)].map((m) => m[1]);
  expect(grants.length).toBeGreaterThan(90);
  expect(grants[grants.length - 1]).toBe('cidadao_do_avesso');
});

const FAKE_USER_ID = '44444444-4444-4444-8444-444444444444';

// O boot do app (esm.sh + Supabase) pode ser lento com a máquina
// carregada no CI; 30s não bastam para boot + fluxo do perfil.
test.setTimeout(60000);

function fakeUuid(prefix, i) {
  return `${prefix}-0000-4000-8000-${String(i).padStart(12, '0')}`;
}

async function installBadgesStub(page) {
  const { badges, catalog } = await readCatalog();
  const badgeRows = badges.map((b, i) => ({
    id: fakeUuid('10000000', i + 1),
    name: b.name,
    slug: b.slug,
    asset_id: null,
    description: b.description,
    image_path: b.image_path,
  }));
  const catalogRows = catalog.map((c, i) => ({
    id: fakeUuid('20000000', i + 1),
    slug: c.slug,
    item_type: 'badge',
    name: badges[i].name,
    description: badges[i].description,
    asset_path: badges[i].image_path,
    rarity: c.rarity,
    tradable: false,
    soulbound: true,
    badge_id: badgeRows[i].id,
    metadata: { criteria: c.criteria, glyph: c.glyph, adopted_number: c.adopted_number, rule: c.rule },
    sort_order: c.adopted_number,
    active: true,
  }));
  // O usuário possui 3 emblemas (os 3 primeiros do catálogo).
  const owned = badgeRows.slice(0, 3);
  const userBadges = owned.map((b) => ({
    user_id: FAKE_USER_ID,
    badge_id: b.id,
    assigned_at: '2026-12-10T00:00:00.000Z',
  }));
  const inventory = owned.map((b, i) => ({
    user_id: FAKE_USER_ID,
    item_id: catalogRows[i].id,
    quantity: 1,
    acquisition_source: 'auto:evaluate',
    acquired_at: '2026-12-10T00:00:00.000Z',
  }));

  await page.addInitScript(
    ({ userId, badgeRows, catalogRows, userBadges, inventory }) => {
      const session = {
        access_token: 'fake-access-token',
        token_type: 'bearer',
        expires_in: 3600 * 24 * 7,
        expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 7,
        refresh_token: 'fake-refresh-token',
        user: {
          id: userId,
          email: 'emblemas@teste.local',
          aud: 'authenticated',
          role: 'authenticated',
          created_at: '2026-12-10T00:00:00.000Z',
        },
      };
      window.localStorage.setItem('sb-uibhdikfgjnzljhuflxx-auth-token', JSON.stringify(session));
      const PROFILE = {
        id: userId,
        handle: 'emblemas-teste',
        display_name: 'Emblemas Teste',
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
      let prefs = {
        user_id: userId,
        participation_mode: 'world',
        allow_post_interference: false,
        allow_profile_interference: false,
        allow_character_visits: true,
      };
      const EQUIP_KEY = '__e2e_equipment';
      const readEquipment = () => {
        try {
          return JSON.parse(window.localStorage.getItem(EQUIP_KEY) || 'null');
        } catch {
          return null;
        }
      };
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
        if (table === 'rpc/staff_directory_public') return Promise.resolve(json([]));
        if (table === 'profiles') return Promise.resolve(json(asObject(PROFILE)));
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
        if (table === 'badges') return Promise.resolve(json(badgeRows));
        if (table === 'user_badges') return Promise.resolve(json(userBadges));
        if (table === 'avesso_item_catalog') return Promise.resolve(json(catalogRows));
        if (table === 'avesso_user_inventory') return Promise.resolve(json(inventory));
        if (table === 'avesso_user_equipment') {
          if (method === 'GET') {
            const eq = readEquipment();
            return Promise.resolve(json(eq ? asObject(eq) : wantsObject ? {} : []));
          }
          if (method === 'POST') {
            let body = {};
            try {
              body = JSON.parse(String(init.body || '{}'));
            } catch {}
            const row = Array.isArray(body) ? body[0] || {} : body;
            const saved = {
              user_id: userId,
              primary_badge_id: row.primary_badge_id ?? null,
              updated_at: row.updated_at || new Date().toISOString(),
            };
            window.localStorage.setItem(EQUIP_KEY, JSON.stringify(saved));
            return Promise.resolve(json(asObject(saved), 201));
          }
        }
        if (table === 'admin_assets') return Promise.resolve(json([]));
        if (method === 'GET') return Promise.resolve(json(wantsObject ? {} : []));
        let body = {};
        try {
          body = JSON.parse(String(init.body || '{}'));
        } catch {}
        return Promise.resolve(json(wantsObject ? body : [body]));
      };
    },
    { userId: FAKE_USER_ID, badgeRows, catalogRows, userBadges, inventory },
  );
}

async function gotoProfile(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#nav-handle')).toHaveText('@emblemas-teste', { timeout: 20000 });
  await page.locator('[data-app-tab="profile"]').click();
  await expect(page.locator('.badge-gallery-total')).toHaveText('100 ARTES ORIGINAIS', {
    timeout: 20000,
  });
}

test.describe('galeria de emblemas (stub)', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'galeria com stub roda só no chromium',
  );

  test('galeria renderiza os 100 emblemas e o contador é dinâmico', async ({ page }) => {
    await installBadgesStub(page);
    await gotoProfile(page);
    await expect(page.locator('.badge-gallery-card')).toHaveCount(100);
    await expect(page.locator('[data-inventory-badge-count]')).toHaveText('3');
    // Os 3 possuídos mostram o estado correto; os demais, não conquistados.
    await expect(page.locator('.badge-gallery-card.is-owned')).toHaveCount(3);
    await expect(page.locator('.badge-gallery-card .badge-gallery-state', { hasText: 'NO INVENTÁRIO' })).toHaveCount(3);
  });

  test('equipar mostra o emblema ao lado do nome em ~16-24px; remover tira', async ({ page }) => {
    await installBadgesStub(page);
    await gotoProfile(page);
    await expect(page.locator('.badge-gallery-card')).toHaveCount(100);

    const equipButton = page.locator('[data-equip-badge]').first();
    await equipButton.click();
    await expect(page.locator('#toast')).toContainText('Emblema equipado.');
    const heroBadge = page.locator('.profile-owner-name .identity-badge');
    await expect(heroBadge).toBeVisible();
    const box = await heroBadge.boundingBox();
    expect(box).not.toBeNull();
    expect(box.width).toBeGreaterThanOrEqual(16);
    expect(box.width).toBeLessThanOrEqual(24);
    await expect(page.locator('.badge-gallery-card.is-equipped')).toHaveCount(1);

    // O mesmo botão vira "remover": o emblema some do nome.
    await page.locator('[data-equip-badge]').first().click();
    await expect(page.locator('#toast')).toContainText('Emblema removido.');
    await expect(page.locator('.profile-owner-name .identity-badge')).toHaveCount(0);
  });
});
