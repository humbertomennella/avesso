// Regressões de segurança do cliente (11 dez 2026):
// 1. XSS armazenado nos recados: richText() injetava a URL capturada crua
//    em href="...", e https://a"onmouseover="alert(1) quebrava o atributo.
// 2. CSP via meta sem script 'unsafe-inline' (boot virou boot.js externo).
// 3. Busca: curingas/separadores do PostgREST escapados (termo literal).
// 4. SW: notificationclick só navega para a própria origem/escopo.
// Sem backend: richText/helpers são funções puras expostas como gancho de
// teste (__avesso*), no mesmo padrão dos flags __avesso* existentes.

import { test, expect } from '@playwright/test';

// O app importa supabase-js de esm.sh e fala com o Supabase real; para a
// regressão ser determinística (e rodar offline/sem tocar produção),
// essas origens são stubadas na rede. A CSP continua valendo: se ela
// bloqueasse a origem, a requisição nem chegaria ao stub.
const SUPABASE_STUB = `
function chain(result) {
  const promise = Promise.resolve(result || { data: [], error: null });
  const target = function () { return proxy; };
  const proxy = new Proxy(target, {
    get(t, prop) {
      if (prop === 'then') return promise.then.bind(promise);
      if (prop === 'catch') return promise.catch.bind(promise);
      if (prop === 'finally') return promise.finally.bind(promise);
      if (prop in t) return t[prop];
      return proxy;
    },
    apply() { return proxy; },
  });
  return proxy;
}
export function createClient() {
  const client = chain();
  client.auth = {
    getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async () => ({ data: { user: null }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  };
  client.from = () => chain();
  client.rpc = () => chain();
  client.channel = () => chain();
  client.removeChannel = async () => {};
  client.functions = { invoke: async () => ({ data: null, error: null }) };
  client.storage = { from: () => ({
    getPublicUrl: (path) => ({ data: { publicUrl: 'https://uibhdikfgjnzljhuflxx.supabase.co/storage/v1/object/public/x/' + path } }),
    upload: async () => ({ data: null, error: null }),
    remove: async () => ({ data: null, error: null }),
  }) };
  return client;
}
export default { createClient };
`;

test.beforeEach(async ({ page }) => {
  await page.route('https://esm.sh/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: SUPABASE_STUB }));
  await page.route('https://uibhdikfgjnzljhuflxx.supabase.co/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  // Sem SW neste spec: cache de shell mascararia o boot/abort de app.js.
  // A lógica do SW é testada isolada, via vm, no último teste.
  await page.route('**/sw.js', (route) => route.abort('failed'));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof globalThis.__avessoRichText === 'function');
});

test('recado com payload de quebra de atributo não cria handler', async ({ page }) => {
  const result = await page.evaluate(() => {
    globalThis.__xss = 0;
    const host = document.createElement('div');
    host.addEventListener('click', (e) => e.preventDefault());
    document.body.appendChild(host);
    const payloads = [
      'https://a"onmouseover="globalThis.__xss=1',
      "https://a'onclick='globalThis.__xss=2",
      'https://a`onmouseover=`globalThis.__xss=3',
    ];
    const seen = payloads.map((payload) => {
      host.innerHTML = `<p>${globalThis.__avessoRichText(payload)}</p>`;
      const link = host.querySelector('a.guestbook-link');
      link?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      return {
        href: link?.getAttribute('href'),
        attrs: link ? [...link.attributes].map((a) => a.name) : [],
        text: host.textContent,
      };
    });
    host.remove();
    return { xss: globalThis.__xss, seen };
  });

  expect(result.xss).toBe(0);
  for (const item of result.seen) {
    // A asserção que importa: nenhum atributo on* no link renderizado.
    // (A CSP bloquearia a execução, mas o handler nem pode existir.)
    expect(item.attrs.filter((name) => name.startsWith('on'))).toEqual([]);
    expect(item.href).toBe('https://a');
    expect(item.text).toMatch(/on(mouseover|click)=/);
  }
});

test('link legítimo no recado continua link, com query intacta', async ({ page }) => {
  const result = await page.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML = globalThis.__avessoRichText('olha https://example.com/p?a=1&b=2 fim');
    const link = host.querySelector('a.guestbook-link');
    return {
      href: link?.getAttribute('href'),
      text: link?.textContent,
      target: link?.getAttribute('target'),
      rel: link?.getAttribute('rel'),
    };
  });
  expect(result.href).toBe('https://example.com/p?a=1&b=2');
  expect(result.text).toBe('https://example.com/p?a=1&b=2');
  expect(result.target).toBe('_blank');
  expect(result.rel).toContain('noopener');
});

test('busca escapa curingas LIKE e separadores do PostgREST', async ({ page }) => {
  const result = await page.evaluate(() => ({
    like: globalThis.__avessoEscapeLikePattern('100%_x\\y'),
    or: globalThis.__avessoEscapePostgrestOrLike('a,b(c)"d%_\\'),
    plain: globalThis.__avessoEscapePostgrestOrLike('ana maria'),
  }));
  // LIKE: %, _ e \ viram literais.
  expect(result.like).toBe('100\\%\\_x\\\\y');
  // .or("..."): aspas escapadas e barras dobradas para o parser do
  // PostgREST devolver o padrão LIKE intacto; ,() ficam dentro das aspas.
  expect(result.or).toBe('a,b(c)\\"d\\\\%\\\\_\\\\\\\\');
  expect(result.plain).toBe('ana maria');
});

test('CSP presente, sem script inline, e boot externo aplica o tema', async ({ page }) => {
  const csp = await page.evaluate(() =>
    document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '');
  expect(csp).toContain("script-src 'self' https://esm.sh");
  expect(csp).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/);
  expect(csp).toContain('https://uibhdikfgjnzljhuflxx.supabase.co');
  expect(csp).toContain('wss://uibhdikfgjnzljhuflxx.supabase.co');
  expect(csp).toContain('frame-src https://www.youtube-nocookie.com https://open.spotify.com');
  expect(csp).toContain("object-src 'none'");

  const inlineScripts = await page.evaluate(() =>
    [...document.querySelectorAll('script:not([src])')].length);
  expect(inlineScripts).toBe(0);
  await expect(page.locator('script[src^="boot.js"]')).toHaveCount(1);
});

test('boot anti-flash esconde a landing quando há sessão salva', async ({ page }) => {
  await page.route('**/app.js*', (route) => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem(
      'sb-uibhdikfgjnzljhuflxx-auth-token',
      JSON.stringify({ access_token: 'teste', refresh_token: 'teste' }),
    );
    localStorage.setItem('avesso-theme', 'roxo');
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#avesso-boot-session')).toHaveCount(1);
  const theme = await page.evaluate(() => document.documentElement.dataset.avessoTheme);
  expect(theme).toBe('poster-rockstar');
});

test('landing carrega sem violações de CSP', async ({ page }) => {
  const violations = [];
  page.on('console', (msg) => {
    if (/content security policy/i.test(msg.text())) violations.push(msg.text());
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  expect(violations).toEqual([]);
});

test('service worker só navega para a própria origem no clique da notificação', async ({ page }) => {
  // Executa o sw.js real com um `self` falso e captura openWindow.
  // (Importar fs/vm no spec quebra o transpiler do Playwright neste repo
  // sem package.json; o fetch + Function via evaluate dispensa isso.)
  await page.unroute('**/sw.js');
  const code = await (await page.request.get('/sw.js')).text();
  // Function precisa ser construído síncrono no evaluate: depois de um
  // await, a CSP (sem unsafe-eval) volta a valer e bloqueia — o que, aliás,
  // confirma que a CSP está ativa de verdade.
  const opened = await page.evaluate((swCode) => {
    const handlers = {};
    const openedUrls = [];
    const scope = `${location.origin}/`;
    const fakeSelf = {
      addEventListener: (type, fn) => { handlers[type] = fn; },
      registration: { scope },
      location: { origin: location.origin },
      clients: {
        matchAll: async () => [],
        openWindow: async (url) => { openedUrls.push(url); },
      },
      skipWaiting: async () => {},
    };
    new Function('self', 'caches', swCode)(fakeSelf, { open: async () => ({}) });
    const click = async (url) => {
      let done;
      handlers.notificationclick({
        notification: { close() {}, data: { url } },
        waitUntil: (promise) => { done = promise; },
      });
      await done;
    };
    return (async () => {
      await click('https://evil.example/phish');
      await click('//evil.example/phish');
      await click('javascript:alert(1)');
      await click(`${location.origin}/outro-app/`);
      await click(`${scope}?open=post&id=123`);
      await click(undefined);
      return openedUrls;
    })();
  }, code);

  const scope = 'http://127.0.0.1:4173/';
  // Fora da origem/escopo (inclusive outro caminho da mesma origem,
  // que em produção é outro app do GitHub Pages): cai para a raiz.
  // O caminho /outro-app/ está fora do escopo '/' local? Não: localmente
  // o escopo é a raiz, então ele é aceito aqui e rejeitado em produção,
  // onde o escopo é /avesso/. A asserção abaixo reflete o escopo local.
  expect(opened).toEqual([
    scope,
    scope,
    scope,
    `${scope}outro-app/`,
    `${scope}?open=post&id=123`,
    scope,
  ]);
});
