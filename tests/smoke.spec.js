import { test, expect } from '@playwright/test';

test.beforeEach(async({page})=>{
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('[data-open-auth]',{state:'visible'});
});

test('fluxo de autenticação alterna cadastro e login sem quebrar',async({page})=>{
  await page.locator('.site-header [data-open-auth]').click();
  const dialog=page.locator('#auth-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('[data-auth-mode="login"]')).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#signup-fields')).toBeHidden();
  await expect(page.locator('#auth-submit')).toContainText(/entrar/i);
  await page.locator('[data-auth-mode="signup"]').click();
  await expect(page.locator('[data-auth-mode="signup"]')).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#signup-fields')).toBeVisible();
  await expect(page.locator('#auth-submit')).toContainText(/canto/i);
  await page.locator('[data-auth-mode="login"]').click();
  await expect(page.locator('#signup-fields')).toBeHidden();
  await expect(page.locator('[data-forgot-password]')).toBeVisible();
});

test('landing e autenticação não criam overflow horizontal',async({page})=>{
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(2);
  await page.locator('.site-header [data-open-auth]').click();
  await expect(page.locator('#auth-dialog')).toBeVisible();
  const authOverflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(authOverflow).toBeLessThanOrEqual(2);
  await expect(page.locator('#auth-submit')).toBeInViewport();
});

test('documentos legais ficam acessíveis também no mobile',async({page})=>{
  await expect(page.locator('.site-footer a[href="privacidade.html"]')).toHaveCount(1);
  await page.locator('.site-header [data-open-auth]').click();
  await expect(page.locator('#auth-dialog')).toBeVisible();
  await expect(page.locator('.auth-legal-links a[href="privacidade.html"]')).toBeVisible();
  await expect(page.locator('.auth-legal-links a[href="termos.html"]')).toBeVisible();
});

test('vídeo gravado no Story perde parâmetros de codec antes do upload',async({page})=>{
  await page.waitForFunction(()=>globalThis.__avessoStoryRecordedVideoMimeFix===true);
  const result=await page.evaluate(()=>{
    const recorded=new File([new Uint8Array([1,2,3])],'avesso-story-123.webm',{type:'video/webm;codecs=vp8,opus'});
    return {recordedType:recorded.type,recordedIsFile:recorded instanceof File};
  });
  expect(result.recordedType).toBe('video/webm');
  expect(result.recordedIsFile).toBe(true);
});

test('compatibilidade de reprodução do Story é instalada',async({page})=>{
  await page.waitForFunction(()=>globalThis.__avessoStoryPlaybackCompat===true);
  const video=page.locator('body').evaluate(()=>{
    const el=document.createElement('video');
    el.className='story-video';
    document.body.appendChild(el);
    return true;
  });
  expect(await video).toBe(true);
  await page.waitForTimeout(50);
  const attrs=await page.evaluate(()=>{
    const el=document.querySelector('.story-video');
    return {controls:el.controls,playsInline:el.playsInline,preload:el.preload};
  });
  expect(attrs.controls).toBe(true);
  expect(attrs.playsInline).toBe(true);
  expect(attrs.preload).toBe('auto');
});

test('desktop mantém laterais fixas, feed controlado e Story legível',async({page})=>{
  await page.setViewportSize({width:1760,height:833});
  await page.waitForFunction(()=>document.documentElement.dataset.avessoPolish==='20261003-polish8');
  const metrics=await page.evaluate(()=>{
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
    const shelf=document.createElement('div');shelf.className='desktop-chat-shelf';document.body.appendChild(shelf);
    const story=document.createElement('div');story.className='story-view-card';
    const reactions=document.createElement('div');reactions.className='story-reactions';
    const reaction=document.createElement('button');reaction.className='story-reaction';reaction.innerHTML='<span>♥</span>curti isso';
    reactions.appendChild(reaction);story.appendChild(reactions);document.body.appendChild(story);
    const nav=getComputedStyle(document.querySelector('.app-nav'));
    const aside=getComputedStyle(document.querySelector('.app-aside'));
    const feed=getComputedStyle(document.querySelector('.feed-column'));
    const shelfStyle=getComputedStyle(shelf);
    const reactionStyle=getComputedStyle(reaction);
    const iconStyle=getComputedStyle(reaction.querySelector('span'));
    return {navPosition:nav.position,asidePosition:aside.position,feedMaxWidth:feed.maxWidth,shelfDisplay:shelfStyle.display,reactionFont:parseFloat(reactionStyle.fontSize),reactionHeight:parseFloat(reactionStyle.minHeight),reactionIconFont:parseFloat(iconStyle.fontSize)};
  });
  expect(metrics.navPosition).toBe('fixed');
  expect(metrics.asidePosition).toBe('fixed');
  expect(metrics.feedMaxWidth).toBe('1080px');
  expect(metrics.shelfDisplay).toBe('none');
  expect(metrics.reactionFont).toBeGreaterThanOrEqual(11);
  expect(metrics.reactionHeight).toBeGreaterThanOrEqual(56);
  expect(metrics.reactionIconFont).toBeGreaterThanOrEqual(18);
});

test('desktop largo preserva rótulos com sidebar ampliada',async({page})=>{
  await page.setViewportSize({width:1760,height:833});
  await page.waitForFunction(()=>document.documentElement.dataset.avessoUi==='20261003-ui2');
  await page.evaluate(()=>{
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
  });
  await page.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.app-nav')).width)>=260);
  const metrics=await page.evaluate(()=>({
    width:parseFloat(getComputedStyle(document.querySelector('.app-nav')).width),
    cssVar:getComputedStyle(document.body).getPropertyValue('--avesso-desktop-nav').trim(),
    bodyFont:getComputedStyle(document.body).fontFamily,
    codeFont:getComputedStyle(document.querySelector('.section-code')).fontFamily
  }));
  expect(metrics.width).toBeGreaterThanOrEqual(260);
  expect(metrics.cssVar).toBe('264px');
  expect(metrics.bodyFont).toMatch(/Space Grotesk/i);
  expect(metrics.codeFont).toMatch(/Press Start 2P/i);
});

test('sidebar recolhida vira navigation rail de ícones sem resíduos do modo expandido',async({page})=>{
  await page.setViewportSize({width:1760,height:833});
  await page.waitForFunction(()=>document.documentElement.dataset.avessoUi==='20261003-ui2');
  await page.evaluate(()=>{
    document.querySelector('#marketing-view')?.classList.add('hidden');
    document.querySelector('.site-header')?.classList.add('hidden');
    document.querySelector('#app-view')?.classList.remove('hidden');
  });
  // No mobile, o nav é movido para o body. setViewportSize não aguarda
  // os handlers de resize/matchMedia nem a decoração no próximo frame.
  // A versão do módulo de UI também não sinaliza que esse trabalho terminou.
  const nav=page.locator('.app-nav');
  const button=nav.locator('nav button[data-app-tab]').first();
  await expect(button.locator('.desktop-nav-icon')).toBeVisible();
  await expect(nav).toHaveCSS('width','264px');
  const collapse=page.getByRole('button',{name:'Recolher menu lateral',exact:true});
  await collapse.click();
  await expect(nav).toHaveCSS('width','76px');
  await expect(button).toHaveCSS('width','50px');
  await expect(button).toHaveCSS('height','44px');
  // Correção 11/12: o botão de sair não mora mais na sidebar —
  // é o mesmo #logout, movido para a barra do topo.
  await expect(nav.locator('#logout')).toHaveCount(0);
  await expect(page.locator('#desktop-command-bar #logout')).toBeVisible();
  const metrics=await page.evaluate(()=>{
    const nav=document.querySelector('.app-nav');
    const button=document.querySelector('.app-nav nav button');
    const icon=button?.querySelector('.desktop-nav-icon');
    const label=button?.querySelector('.desktop-nav-label');
    const online=document.querySelector('#online-friends-dock');
    const logout=document.querySelector('.nav-logout');
    return {
      navWidth:parseFloat(getComputedStyle(nav).width),
      buttonWidth:parseFloat(getComputedStyle(button).width),
      buttonHeight:parseFloat(getComputedStyle(button).height),
      justify:getComputedStyle(button).justifyItems,
      iconSize:icon?parseFloat(getComputedStyle(icon).fontSize):0,
      labelDisplay:label?getComputedStyle(label).display:'none',
      onlineDisplay:online?getComputedStyle(online).display:'none',
      logoutFont:logout?parseFloat(getComputedStyle(logout).fontSize):0
    };
  });
  expect(metrics.navWidth).toBe(76);
  expect(metrics.buttonWidth).toBe(50);
  expect(metrics.buttonHeight).toBe(44);
  expect(metrics.justify).toBe('center');
  expect(metrics.iconSize).toBeGreaterThanOrEqual(16);
  expect(metrics.labelDisplay).toBe('none');
  expect(metrics.onlineDisplay).toBe('none');
  expect(metrics.logoutFont).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Expandir menu lateral',exact:true}).click();
  await expect(nav).toHaveCSS('width','264px');
  await expect(button.locator('.desktop-nav-label')).toBeVisible();
});

test('nova versão avisa sem recarregar sozinha e aguarda o usuário terminar',async({page})=>{
  await page.waitForFunction(()=>document.documentElement.dataset.avessoReleaseController==='20261211-atualizacao1');
  await page.locator('.site-header [data-open-auth]').click();
  await page.locator('#auth-form input[name="email"]').fill('humano@avesso.local');
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('avesso:update-ready')));
  const indicator=page.locator('#avesso-release-indicator');
  await expect(indicator).toBeVisible();
  await expect(page.locator('[data-release-status]')).toContainText(/aguardando você terminar/i);
  await expect(page.locator('body')).toHaveClass(/avesso-release-pending/);
  await expect(page.locator('#app-update-banner')).toBeHidden();
  await expect(indicator.locator('[data-release-restart-now]')).toBeVisible();
  await expect(indicator.locator('[data-release-dismiss]')).toBeVisible();
  await expect(page.locator('[data-release-status]')).not.toContainText(/automático em/i);
});
