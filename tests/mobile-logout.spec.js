import { test, expect } from '@playwright/test';

// No mobile não havia nenhuma forma de sair da conta: o .nav-logout da
// sidebar é display:none abaixo de 760px e o "seu canto" só tem
// "encerrar outras sessões" (que mantém ESTA sessão). A saída vive no
// menu "mais", última linha, no mesmo estilo das outras linhas de
// atalho. O clique reaproveita o #logout do desktop (markPresenceOffline
// + supabase.auth.signOut), então aqui só se verifica presença e
// visibilidade — o clique real derrubaria a sessão, e o fluxo de saída
// em si já é o do desktop, coberto pelo comportamento existente.
async function gotoHome(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-open-auth]', { state: 'visible' });
  await page.waitForFunction(() => document.documentElement.dataset.avessoPolish === '20261003-polish8');
  await page.waitForFunction(() => document.documentElement.dataset.avessoUi === '20261003-ui2');
  // O menu "mais" vive no shell logado: sem sessão o #app-view fica
  // escondido e o mobile.js suprime o nav inteiro (mobile-nav-suppressed,
  // display:none) — o botão "mais" nem existe na tela de login. Sem o
  // unhide, o teste mede um estado que o usuário logado nunca vê.
  await page.evaluate(() => {
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
    document.body.classList.add('avesso-feed-home');
  });
  await page.waitForTimeout(400);
}

test('o menu "mais" no mobile tem a linha desconectar', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 821, 'só mobile: o desconectar do desktop é o .nav-logout da sidebar');
  await gotoHome(page);
  const moreButton = page.locator('[data-mobile-more]');
  await expect(moreButton).toBeVisible();
  await moreButton.click();
  const logoutRow = page.locator('#avesso-mobile-more-sheet [data-mobile-ux-logout]');
  await expect(logoutRow).toBeVisible();
  // O rótulo vive no <span>; o <i>×</i> é só o ícone da linha.
  await expect(logoutRow.locator('span')).toHaveText('desconectar');
  // Última linha do menu, depois da linha de tema.
  const order = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#avesso-mobile-more-sheet .mobile-notification-row')].map((el) => el.dataset.mobileUxLogout ? 'logout' : (el.dataset.avessoThemeToggle !== undefined ? 'tema' : 'outra'));
    return rows;
  });
  expect(order[order.length - 1]).toBe('logout');
  expect(order).toContain('tema');
});
