import { test, expect } from '@playwright/test';

// RÁDIO AVESSO — página própria (12 dez 2026).
// A rádio mora só na página dela: sair desmonta e para o áudio.
// Praça é lugar de conversa, sem aparelho montado nela.
test('rádio só existe na página dela e para ao sair', async ({ page }) => {
  await page.goto('/');
  // Entrada própria na navegação, sem montar nada na Praça.
  await expect(page.locator('[data-app-tab="radio"]')).toHaveCount(1);
  await expect(page.locator('.radio-pagina')).toHaveCount(0);

  // Comportamento isolado do componente, sem depender de login:
  // renderiza, sintoniza (iframe oficial) e desmonta ao trocar de aba.
  await page.evaluate(() => {
    document.body.innerHTML =
      '<nav><button data-app-tab="feed">feed</button></nav>' +
      '<div id="feed-status"></div><div id="feed-list"></div>';
  });
  await page.addScriptTag({ url: '/radio-avesso.js' });
  await page.evaluate(() => window.AvessoRadio.render());
  await expect(page.locator('#feed-list .radio-pagina')).toHaveCount(1);
  await page.locator('.radio-play').click();
  await expect(page.locator('.radio-palco iframe')).toHaveCount(1);
  await expect(page.locator('.radio-palco iframe'))
    .toHaveAttribute('src', /youtube-nocookie\.com\/embed\/PRpiBpDy7MQ/);
  await page.locator('[data-app-tab="feed"]').click();
  await expect(page.locator('.radio-pagina')).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveCount(0);
});
