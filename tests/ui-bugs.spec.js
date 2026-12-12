// Regressões dos bugs de uso (11 dez 2026) — sem staging: fixtures
// de DOM/CSS + asserções de fonte onde a função vive no escopo do
// módulo (onboarding/recado/apagar post não são exportados).
import { test, expect } from '@playwright/test';

// Sem import estático de 'node:*' (loader quebra sem package.json,
// ver tests/reactions.spec.js): leitura de fonte via import dinâmico.
async function readSource(rel) {
  const fs = await import('node:fs');
  const path = await import('node:path');
  return fs.readFileSync(path.join(process.cwd(), rel), 'utf-8');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
});

test('apagar post usa diálogo do site, não confirm() nativo', async ({ page }) => {
  const appJs = await readSource('app.js');
  const fn = appJs.slice(appJs.indexOf('async function deleteOwnPost'));
  const body = fn.slice(0, fn.indexOf('\nfunction ', 10));
  expect(body).not.toContain('confirm(');
  expect(body).toContain('confirmDialog(');
  await expect(page.locator('#avesso-confirm-dialog')).toHaveCount(1);
  await expect(page.locator('#avesso-confirm-dialog [data-confirm-yes]')).toHaveCount(1);
  await expect(page.locator('#avesso-confirm-dialog [data-confirm-no]')).toHaveCount(1);
});

test('rever introdução: diálogo é criado antes de renderizar (B9)', async () => {
  const appJs = await readSource('app.js');
  const fn = appJs.slice(appJs.indexOf('function openOnboarding'));
  const line = fn.slice(0, fn.indexOf('\n'));
  expect(line.indexOf('ensureOnboardingDialog()')).toBeLessThan(line.indexOf('renderOnboarding()'));
});

test('banner de rede não cobre o topo nem bloqueia clique', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const desktop = await page.evaluate(() => {
    const b = document.createElement('div');
    b.className = 'connection-status-banner reconnecting';
    b.textContent = 'REDE INSTÁVEL // realtime reconectando...';
    document.body.appendChild(b);
    const r = b.getBoundingClientRect();
    const cs = getComputedStyle(b);
    return { top: r.top, height: r.height, pointerEvents: cs.pointerEvents };
  });
  // Abaixo da barra de comando fixa (~56px) e sem capturar clique.
  expect(desktop.top).toBeGreaterThanOrEqual(66);
  expect(desktop.pointerEvents).toBe('none');

  await page.setViewportSize({ width: 412, height: 915 });
  const mobile = await page.evaluate(() => {
    const b = document.querySelector('.connection-status-banner');
    const r = b.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height };
  });
  // Embaixo, acima da nav, sem esticar pela tela (top+bottom).
  expect(mobile.height).toBeLessThan(90);
  expect(mobile.bottom).toBeLessThanOrEqual(915);
  expect(mobile.top).toBeGreaterThan(400);
});

test('recado no próprio Canto: formulário na UI e migration preparada (B16)', async () => {
  const appJs = await readSource('app.js');
  expect(appJs).toContain('deixe um recado na sua própria parede');
  expect(appJs).toContain("sendGuestbookEntry(state.profile.id)");
  expect(appJs).not.toContain('profileId===state.profile.id)return');
  const sql = await readSource('supabase/migrations/20261212000000_guestbook_self_recado.sql');
  expect(sql).toContain('profile_id=author_id');
  expect(sql).toContain('is_user_suspended');
});

test('Ctrl+K dispara a busca em qualquer largura, inclusive Habitantes', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.evaluate(() => {
    window.__openSearchCount = 0;
    window.addEventListener('avesso:open-search', () => { window.__openSearchCount += 1; });
    const world = document.createElement('section');
    world.className = 'inhabitants-world';
    world.textContent = 'HABITANTES DO AVESSO';
    document.body.appendChild(world);
  });
  await page.keyboard.press('Control+k');
  await expect.poll(() => page.evaluate(() => window.__openSearchCount)).toBe(1);
});

test('avatar do gatilho do compositor não vaza para o desktop (B19)', async ({ page }) => {
  await page.evaluate(() => {
    const launcher = document.createElement('button');
    launcher.className = 'mobile-ux-composer-launcher';
    launcher.id = 'ui-bugs-launcher-fixture';
    launcher.innerHTML = '<span class="mobile-ux-launcher-avatar"><img alt="" width="315" height="330"></span><span><b>Quem precisa ser visto?</b></span><i>＋</i>';
    document.body.appendChild(launcher);
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.locator('#ui-bugs-launcher-fixture')).toBeHidden();
  await page.setViewportSize({ width: 412, height: 915 });
  const box = await page.locator('#ui-bugs-launcher-fixture .mobile-ux-launcher-avatar').boundingBox();
  expect(box.width).toBeLessThanOrEqual(40);
  expect(box.height).toBeLessThanOrEqual(40);
});

test('campo da Praça ganha respiro do player fixo', async ({ page }) => {
  await page.evaluate(() => {
    document.body.classList.add('avesso-trilha-on');
    const plaza = document.createElement('section');
    plaza.className = 'plaza-world';
    plaza.innerHTML = '<form class="plaza-chat-form"><input><button>enviar</button></form>';
    document.body.appendChild(plaza);
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  const margin = await page.evaluate(() =>
    parseFloat(getComputedStyle(document.querySelector('.plaza-world')).marginBottom));
  expect(margin).toBeGreaterThanOrEqual(100);
  await page.setViewportSize({ width: 412, height: 915 });
  const heights = await page.evaluate(() => ({
    plaza: document.querySelector('.plaza-world').getBoundingClientRect().height,
    vh: window.innerHeight,
  }));
  // Altura útil menos nav (~70) e faixa do player (~90).
  expect(heights.plaza).toBeLessThan(heights.vh - 140);
});

test('resumo da busca não cola número e texto ("0 resultados")', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  const gap = await page.evaluate(() => {
    const s = document.createElement('div');
    s.className = 'global-search-summary';
    s.innerHTML = '<b>0</b> <span>resultados em até 6 áreas</span>';
    document.body.appendChild(s);
    const b = s.querySelector('b').getBoundingClientRect();
    const span = s.querySelector('span').getBoundingClientRect();
    return span.left - b.right;
  });
  expect(gap).toBeGreaterThanOrEqual(4);
});
