import { test, expect } from '@playwright/test';

// Player da trilha própria (trilha-player.js): toca ao logar em ordem
// aleatória e loop, só pausar/retomar + volume, preferência salva.
//
// Nada aqui depende de áudio real nem baixa os MP3 de verdade:
// - HTMLMediaElement.play é mockado via addInitScript (resolve ou
//   rejeita NotAllowedError até o primeiro gesto, como um navegador
//   com autoplay bloqueado);
// - os .mp3 são interceptados e respondidos com um MP3 silencioso
//   mínimo, e os requests são contabilizados para provar que no
//   máximo a faixa atual + o preload da próxima são pedidos;
// - o login é simulado alternando .hidden do #app-view, o mesmo
//   sinal que enterApp()/leaveApp() produzem (padrão dos outros
//   specs: smoke, theme-toggle, mobile-logout).

// Frames MPEG1 Layer III silenciosos (128kbps/44.1kHz): MP3 válido o
// bastante para o elemento carregar sem disparar 'error'. Longo
// (~100s) para o WebKit não disparar 'ended' natural no meio do
// teste se ele iniciar a reprodução por baixo do mock de play().
function silentMp3(frames = 4000) {
  const frame = Buffer.alloc(417);
  frame[0] = 0xff; frame[1] = 0xfb; frame[2] = 0x90; frame[3] = 0x00;
  return Buffer.concat(Array.from({ length: frames }, () => frame));
}
const SILENT_MP3 = silentMp3();

async function installTrilhaMocks(page, { autoplay = 'resolve', pref = null } = {}) {
  const mp3Requests = [];
  // No WebKit mobile o page.route nem sempre intercepta pedidos de
  // mídia; o evento request observa mesmo quando a rota é bypassada.
  page.on('request', (request) => {
    const pathname = new URL(request.url()).pathname;
    if (pathname.includes('/assets/trilha/') && pathname.endsWith('.mp3')) {
      mp3Requests.push(pathname.split('/').pop());
    }
  });
  await page.route('**/assets/trilha/*.mp3', async (route) => {
    mp3Requests.push(new URL(route.request().url()).pathname.split('/').pop());
    // WebKit exige Range para mídia: sem 206 ele dispara 'error' no
    // elemento e o player (corretamente) pula a faixa. Responder
    // Range como um servidor de verdade (GitHub Pages faz isso).
    const range = route.request().headers()['range'];
    const match = range && /^bytes=(\d+)-(\d*)$/.exec(range);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), SILENT_MP3.length - 1) : SILENT_MP3.length - 1;
      await route.fulfill({
        status: 206,
        contentType: 'audio/mpeg',
        headers: {
          'accept-ranges': 'bytes',
          'content-range': `bytes ${start}-${end}/${SILENT_MP3.length}`,
          'content-length': String(end - start + 1),
        },
        body: SILENT_MP3.subarray(start, end + 1),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'audio/mpeg',
      headers: {
        'accept-ranges': 'bytes',
        'content-length': String(SILENT_MP3.length),
      },
      body: SILENT_MP3,
    });
  });
  await page.addInitScript(({ autoplayMode, initialPref }) => {
    if (initialPref) {
      window.localStorage.setItem('avesso-trilha-pref-v1', JSON.stringify(initialPref));
    }
    window.__trilhaPlayCalls = 0;
    window.__trilhaGestureSeen = false;
    document.addEventListener('pointerdown', () => { window.__trilhaGestureSeen = true; }, true);
    document.addEventListener('keydown', () => { window.__trilhaGestureSeen = true; }, true);
    HTMLMediaElement.prototype.play = function play() {
      window.__trilhaPlayCalls++;
      if (autoplayMode === 'reject' && !window.__trilhaGestureSeen) {
        const error = new Error('autoplay bloqueado (mock)');
        error.name = 'NotAllowedError';
        return Promise.reject(error);
      }
      return Promise.resolve();
    };
  }, { autoplayMode: autoplay, initialPref: pref });
  return mp3Requests;
}

async function gotoLanding(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoTrilha === '20261211-trilha1');
}

async function enterApp(page) {
  await page.evaluate(() => {
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
    document.body.classList.add('avesso-feed-home');
  });
  await expect(page.locator('#avesso-trilha-player')).toBeVisible();
}

async function leaveApp(page) {
  await page.evaluate(() => {
    document.querySelector('#app-view')?.classList.add('hidden');
    document.querySelector('#marketing-view')?.classList.remove('hidden');
    document.querySelector('.site-header')?.classList.remove('hidden');
    document.body.classList.remove('avesso-feed-home');
  });
}

const player = (page) => page.locator('#avesso-trilha-player');
const isMobileViewport = (page) => (page.viewportSize()?.width ?? 0) < 821;

test('sem login não há player nem download; ao entrar toca com nome e kicker, sem avançar/voltar', async ({ page }) => {
  const mp3Requests = await installTrilhaMocks(page);
  await gotoLanding(page);
  await expect(player(page)).toHaveCount(0);
  expect(mp3Requests).toEqual([]);

  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');
  await expect(player(page).locator('.trilha-kicker')).toHaveText('TRILHA // AVESSO.SYS • ALEATÓRIO • LOOP');
  const name = player(page).locator('.trilha-name');
  await expect(name).not.toBeEmpty();
  const nameSize = await name.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(nameSize).toBeGreaterThanOrEqual(13);

  // Só pausar/retomar: um único botão, nenhum avançar/voltar.
  await expect(player(page).locator('button')).toHaveCount(1);
  await expect(player(page).getByRole('button', { name: /avançar|próxima|voltar|anterior/i })).toHaveCount(0);
  const toggle = player(page).locator('.trilha-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).toHaveAttribute('aria-label', /pausar/i);
  await expect(player(page).getByLabel(/volume da trilha/i)).toBeVisible();
});

test('não baixa o repertório: no máximo faixa atual + preload da próxima', async ({ page, browserName }) => {
  const mp3Requests = await installTrilhaMocks(page);
  await gotoLanding(page);
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');
  // A atual toca e a próxima pré-carrega: exatamente 2 arquivos.
  if (browserName === 'webkit') {
    // WebKit (mobile) não expõe pedidos de mídia nem ao page.route
    // nem ao evento request de forma confiável: prova o mesmo
    // invariante pelo DOM — exatamente 2 slots de áudio, com
    // arquivos distintos (atual + próxima), nenhum outro.
    await expect.poll(() => page.evaluate(() => {
      const audios = [...document.querySelectorAll('#avesso-trilha-player audio')];
      return {
        slots: audios.length,
        files: new Set(audios.map((a) => a.dataset.trackFile)).size,
        current: audios.filter((a) => a.dataset.current === 'true').length,
      };
    })).toEqual({ slots: 2, files: 2, current: 1 });
    await page.waitForTimeout(600);
    expect(new Set(mp3Requests).size).toBeLessThanOrEqual(2);
  } else {
    await expect.poll(() => new Set(mp3Requests).size).toBe(2);
    await page.waitForTimeout(600);
    expect(new Set(mp3Requests).size).toBe(2);
  }
});

test('autoplay bloqueado arma o primeiro gesto, sem banner', async ({ page }) => {
  await installTrilhaMocks(page, { autoplay: 'reject' });
  await gotoLanding(page);
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'armado');
  await expect(player(page).locator('.trilha-toggle')).toHaveAttribute('aria-pressed', 'true');
  // Primeiro toque/clique fora do player inicia, transparente.
  // (No mobile o .feed-header sticky intercepta o clique no título;
  // clicar no próprio header é o gesto equivalente e inofensivo.)
  await page.locator('.feed-header').click({ position: { x: 24, y: 24 } });
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');
});

test('clique de login arma o áudio (prime) antes de entrar', async ({ page }) => {
  const mp3Requests = await installTrilhaMocks(page, { autoplay: 'reject' });
  await gotoLanding(page);
  await page.locator('.site-header [data-open-auth]').click();
  await expect(page.locator('#auth-dialog')).toBeVisible();
  await page.locator('#auth-submit').click();
  // O prime chamou play() dentro do gesto, ainda sem player no DOM
  // e pedindo uma única faixa.
  await expect.poll(() => page.evaluate(() => window.__trilhaPlayCalls)).toBeGreaterThanOrEqual(1);
  await expect(player(page)).toHaveCount(0);
  expect(new Set(mp3Requests).size).toBeLessThanOrEqual(1);
  await page.evaluate(() => document.querySelector('#auth-dialog')?.close?.());
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');
});

test('shuffle sem repetir até esgotar, depois reembaralha em loop', async ({ page }) => {
  await installTrilhaMocks(page);
  await gotoLanding(page);
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');

  const sequence = [await player(page).getAttribute('data-track')];
  for (let i = 0; i < 13; i++) {
    const previous = sequence[sequence.length - 1];
    await page.evaluate(() => {
      document.querySelector('#avesso-trilha-player audio[data-current="true"]')
        ?.dispatchEvent(new Event('ended'));
    });
    await page.waitForFunction(
      (prev) => document.querySelector('#avesso-trilha-player')?.dataset.track !== prev,
      previous,
    );
    await expect(player(page)).toHaveAttribute('data-state', 'tocando');
    sequence.push(await player(page).getAttribute('data-track'));
  }
  expect(new Set(sequence.slice(0, 7)).size).toBe(7);
  expect(new Set(sequence.slice(7, 14)).size).toBe(7);
  expect(sequence[7]).not.toBe(sequence[6]);
});

test('pausar persiste após reload e não religa sozinho; retomar volta a tocar', async ({ page }) => {
  const mp3Requests = await installTrilhaMocks(page);
  await gotoLanding(page);
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');

  await player(page).locator('.trilha-toggle').click();
  await expect(player(page)).toHaveAttribute('data-state', 'pausado');
  await expect(player(page).locator('.trilha-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(player(page).locator('.trilha-toggle')).toHaveAttribute('aria-label', /retomar/i);
  // Conjunto de arquivos, não contagem bruta: pedidos Range da
  // mesma faixa podem chegar atrasados depois do reload.
  const filesBeforeReload = new Set(mp3Requests);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoTrilha === '20261211-trilha1');
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'pausado');
  expect(await page.evaluate(() => window.__trilhaPlayCalls)).toBe(0);
  expect(new Set(mp3Requests)).toEqual(filesBeforeReload);

  await player(page).locator('.trilha-toggle').click();
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');
});

test('preferência desligada de início: entra pausado e não baixa nada', async ({ page }) => {
  const mp3Requests = await installTrilhaMocks(page, { pref: { enabled: false, volume: 0.5 } });
  await gotoLanding(page);
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'pausado');
  await page.waitForTimeout(400);
  expect(mp3Requests).toEqual([]);
  expect(await page.evaluate(() => window.__trilhaPlayCalls)).toBe(0);
});

test('volume baixo padrão e volume escolhido persiste', async ({ page }) => {
  await installTrilhaMocks(page);
  await gotoLanding(page);
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');
  const slider = player(page).locator('.trilha-volume-input');
  await expect(slider).toHaveValue('35');
  const volume = () => page.evaluate(() =>
    document.querySelector('#avesso-trilha-player audio[data-current="true"]')?.volume);
  expect(await volume()).toBeCloseTo(0.35, 2);

  await slider.evaluate((el) => {
    el.value = '80';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await volume()).toBeCloseTo(0.8, 2);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoTrilha === '20261211-trilha1');
  await enterApp(page);
  await expect(player(page).locator('.trilha-volume-input')).toHaveValue('80');
  expect(await volume()).toBeCloseTo(0.8, 2);
});

test('deslogar remove o player e relogar não duplica', async ({ page }) => {
  await installTrilhaMocks(page);
  await gotoLanding(page);
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');
  await leaveApp(page);
  await expect(player(page)).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/avesso-trilha-on/);
  await enterApp(page);
  await expect(player(page)).toHaveCount(1);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');
});

test('mobile: barra acima da nav recolhe ao rolar para baixo e reabre ao subir ou tocar', async ({ page }) => {
  test.skip(!isMobileViewport(page), 'só mobile: no PC é card fixo no canto');
  await installTrilhaMocks(page);
  await gotoLanding(page);
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');

  const nav = page.locator('.avesso-mobile-nav');
  await expect(nav).toBeVisible();
  const playerBox = await player(page).boundingBox();
  const navBox = await nav.boundingBox();
  expect(playerBox.y + playerBox.height).toBeLessThanOrEqual(navBox.y + 1);
  const toggleBox = await player(page).locator('.trilha-toggle').boundingBox();
  expect(toggleBox.width).toBeGreaterThanOrEqual(44);
  expect(toggleBox.height).toBeGreaterThanOrEqual(44);

  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.id = 'trilha-test-spacer';
    spacer.style.height = '3000px';
    document.body.appendChild(spacer);
  });
  await page.evaluate(() => window.scrollTo(0, 700));
  await expect(player(page)).toHaveAttribute('data-collapsed', 'true');
  await expect(player(page).locator('.trilha-meta')).toBeHidden();
  await expect(player(page).locator('.trilha-toggle')).toBeVisible();

  await page.evaluate(() => window.scrollTo(0, 150));
  await expect(player(page)).toHaveAttribute('data-collapsed', 'false');
  await expect(player(page).locator('.trilha-meta')).toBeVisible();

  // Recolhe de novo e reabre tocando na pílula, sem pausar.
  await page.evaluate(() => window.scrollTo(0, 800));
  await expect(player(page)).toHaveAttribute('data-collapsed', 'true');
  await player(page).locator('.trilha-eq').click();
  await expect(player(page)).toHaveAttribute('data-collapsed', 'false');
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');
});

test('desktop: card no canto inferior direito e desvia da DM minimizada', async ({ page }) => {
  test.skip(isMobileViewport(page), 'só desktop: no mobile é barra recolhível');
  await installTrilhaMocks(page);
  await gotoLanding(page);
  await enterApp(page);
  await expect(player(page)).toHaveAttribute('data-state', 'tocando');

  const viewport = page.viewportSize();
  const box = await player(page).boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(290);
  // Volume ampliado a pedido do Humberto (12/12): card ~364px.
  expect(box.width).toBeLessThanOrEqual(380);
  const slider = await player(page).locator('input[type="range"]').boundingBox();
  expect(slider.width).toBeGreaterThanOrEqual(90);
  expect(viewport.width - (box.x + box.width)).toBeLessThanOrEqual(24);
  expect(viewport.height - (box.y + box.height)).toBeLessThanOrEqual(24);

  // DM minimizada mora no mesmo canto: o card sobe para cima dela.
  await page.evaluate(() => {
    const dm = document.createElement('div');
    dm.className = 'dm-floating-window minimized';
    dm.id = 'trilha-test-dm';
    document.body.appendChild(dm);
  });
  await expect.poll(async () => (await player(page).boundingBox()).y).toBeLessThan(box.y - 40);
  await page.evaluate(() => document.querySelector('#trilha-test-dm')?.remove());
});
