// Banner NOVA VERSÃO (release-controller.js) — 2026-12-11.
//
// Regressão que isto trava: a detecção antiga dependia só do Service
// Worker mudar de bytes; como o sw.js é estático entre PRs, o banner
// nunca disparou nos deploys de 11/12/2026. Agora a verificação busca
// version.json + index.html com cache:'no-store' e compara com a
// página em execução (meta avesso-build + carimbos ?v=).
//
// Mesmo padrão dos specs mobile/topbar: sem sessão, gotoAppView igual.
// A "troca de versão" é simulada com stub de window.fetch via
// addInitScript (page.route não intercepta no WebKit o fetch que
// passa pelo service worker — mesma limitação do spec de auth; o
// banner em si funciona no Safari, quem falhava era o stub). O
// clique em atualizar é observado pelo evento
// cancelável avesso:update-reload (preventDefault evita o reload de
// verdade e o loop de recarregar na mesma página de teste).

import { test, expect } from '@playwright/test';

// Build atual lido do index.html real (meta avesso-build): hardcodar
// o carimbo fazia o teste quebrar a cada deploy que trocava o build.
const CURRENT_BUILD = (() => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');
  const m = html.match(/name="avesso-build" content="([^"]+)"/);
  if (!m) throw new Error('meta avesso-build ausente no index.html');
  return m[1];
})();

async function gotoAppView(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(
    () => document.documentElement.dataset.avessoReleaseController === '20261211-atualizacao1'
  );
  await page.evaluate(() => {
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
    document.body.classList.add('avesso-feed-home');
    document.querySelector('#feed-status')?.classList.add('hidden');
  });
  await page.waitForTimeout(400);
}

const banner = (page) => page.locator('#avesso-release-indicator');
const isMobileViewport = (page) => (page.viewportSize()?.width ?? 0) < 821;

// Stub do remoto (version.json + index.html) no window.fetch, antes
// de qualquer script da página: `remote` é mutável via evaluate para
// simular deploy novo no meio do teste. O index.html real é buscado
// com o fetch original e só o carimbo do build é trocado.
async function stubRemote(page, remote) {
  await page.addInitScript(({ current, initial }) => {
    window.__avessoTestRemote = { build: initial.build, indexBuild: initial.indexBuild };
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (url.includes('version.json')) {
        return new Response(
          JSON.stringify({ build: window.__avessoTestRemote.build }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('index.html')) {
        const response = await originalFetch(input, init);
        const html = (await response.text())
          .replaceAll(current, window.__avessoTestRemote.indexBuild);
        return new Response(html, { status: response.status, headers: response.headers });
      }
      return originalFetch(input, init);
    };
  }, { current: CURRENT_BUILD, initial: remote });
}

async function setRemote(page, patch) {
  await page.evaluate((values) => Object.assign(window.__avessoTestRemote, values), patch);
}

async function checkNow(page) {
  return page.evaluate(() => window.avessoCheckForUpdates());
}

test('sem deploy novo não há banner; troca de versão faz o banner aparecer', async ({ page }) => {
  const remote = { build: CURRENT_BUILD, indexBuild: CURRENT_BUILD };
  await stubRemote(page, remote);
  await gotoAppView(page);

  // Verificação inicial (load) + forçada: remoto == página, sem banner.
  await checkNow(page);
  await expect(banner(page)).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-avesso-update', 'current');

  // Deploy novo: version.json passa a anunciar outro build.
  await setRemote(page, { build: '20990101-teste2' });
  await checkNow(page);
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toContainText('NOVA VERSÃO');
  await expect(banner(page).locator('[data-release-restart-now]')).toBeVisible();
  await expect(banner(page).locator('[data-release-dismiss]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-avesso-update', 'ready');

  // Geometria: banner dentro da viewport, acima da nav inferior no
  // mobile e acima do card/barra da trilha quando ela está presente.
  const box = await banner(page).boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  const player = page.locator('#avesso-trilha-player');
  if (await player.count()) {
    const playerBox = await player.boundingBox();
    if (playerBox) {
      // Sem sobreposição vertical com o player (banner acima dele).
      expect(box.y + box.height).toBeLessThanOrEqual(playerBox.y + 2);
    }
  }
  if (isMobileViewport(page)) {
    const navBox = await page.locator('.avesso-mobile-nav').boundingBox();
    if (navBox) expect(box.y + box.height).toBeLessThanOrEqual(navBox.y + 2);
  }
});

test('atualizar agora aciona o caminho de reload sem recarregar em loop', async ({ page }) => {
  const remote = { build: '20990101-teste2', indexBuild: CURRENT_BUILD };
  await stubRemote(page, remote);
  await gotoAppView(page);
  await checkNow(page);
  await expect(banner(page)).toBeVisible();

  // preventDefault no evento cancelável = o teste assume o reload;
  // a flag prova que o caminho foi acionado para esta versão.
  await page.evaluate(() => {
    window.__updateReloadBuild = null;
    window.addEventListener('avesso:update-reload', (event) => {
      window.__updateReloadBuild = event.detail?.build;
      event.preventDefault();
    });
  });
  await banner(page).locator('[data-release-restart-now]').click();
  await expect.poll(() => page.evaluate(() => window.__updateReloadBuild))
    .toBe('20990101-teste2');
  await expect(page.locator('html'))
    .toHaveAttribute('data-avesso-update-reload', '20990101-teste2');
  const flag = await page.evaluate(
    () => sessionStorage.getItem('avesso.release.last-restart')
  );
  expect(flag).toContain('20990101-teste2');
});

test('dispensar some para esta versão e volta na versão seguinte', async ({ page }) => {
  const remote = { build: '20990101-teste2', indexBuild: CURRENT_BUILD };
  await stubRemote(page, remote);
  await gotoAppView(page);
  await checkNow(page);
  await expect(banner(page)).toBeVisible();

  await banner(page).locator('[data-release-dismiss]').click();
  await expect(banner(page)).toBeHidden();
  expect(await page.evaluate(
    () => localStorage.getItem('avesso.update.dismissed-build')
  )).toBe('20990101-teste2');

  // Mesma versão de novo (próxima verificação/foco): continua escondido.
  await checkNow(page);
  await expect(banner(page)).toBeHidden();

  // Versão seguinte: o aviso volta.
  await setRemote(page, { build: '20990102-teste3' });
  await checkNow(page);
  await expect(banner(page)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-avesso-update', 'ready');
});

test('index.html remoto com carimbo novo dispara mesmo sem version.json novo', async ({ page }) => {
  // Caminho sem CI: version.json igual ao da página, mas o index.html
  // remoto traz meta avesso-build (e ?v= do app.js) de outro deploy.
  const remote = { build: CURRENT_BUILD, indexBuild: CURRENT_BUILD };
  await stubRemote(page, remote);
  await gotoAppView(page);
  await checkNow(page);
  await expect(banner(page)).toBeHidden();

  await setRemote(page, { indexBuild: '20990103-teste4' });
  await checkNow(page);
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toContainText('NOVA VERSÃO');
});
