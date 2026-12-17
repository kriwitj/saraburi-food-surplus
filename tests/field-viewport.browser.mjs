import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function verifyFieldViewport(page, origin, output) {
  const check = async label => {
    await page.waitForFunction(() => {
      const frame = [...document.querySelectorAll('.field-workspace')].find(el => el.getClientRects().length)?.getBoundingClientRect();
      return frame && Math.abs(frame.height - window.visualViewport.height) < 2;
    });
    const bounds = await page.evaluate(() => {
      const rect = selector => {
        const r = [...document.querySelectorAll(selector)].find(el => el.getClientRects().length).getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
      };
      return { header: rect('.mobile-app-header'), nav: rect('.mobile-app-nav, .field-action-bar'),
        top: visualViewport.offsetTop, bottom: visualViewport.offsetTop + visualViewport.height,
        scroll: document.scrollingElement.scrollTop, width: innerWidth, page: document.documentElement.scrollWidth };
    });
    assert.ok(bounds.header.top >= bounds.top - 1, `${label}: header clipped`);
    assert.ok(bounds.nav.bottom <= bounds.bottom + 1, `${label}: navigation clipped`);
    assert.ok(Math.abs(bounds.nav.bottom - bounds.bottom) < 2, `${label}: gap below navigation`);
    assert.ok(bounds.header.bottom < bounds.nav.top, `${label}: header overlaps navigation`);
    assert.ok(bounds.page <= bounds.width, `${label}: horizontal overflow`);
    assert.equal(bounds.scroll, 0, `${label}: document scrolled`);
  };

  await page.goto(origin + '/field/receive');
  await page.locator('.app-splash:visible').waitFor({ state: 'hidden' });
  await page.locator('.field-action-bar').waitFor();
  assert.equal(await page.locator('.mobile-app-nav').count(),0);
  assert.ok(await page.getByRole('button',{name:'ถัดไป'}).isDisabled());
  const header = page.locator('header.mobile-app-header');
  assert.equal(await header.getByRole('listitem').count(), 3);
  await header.locator('[aria-current="step"]').waitFor();
  for (const [width, height, label] of [[320, 568, 'narrow'], [390, 844, 'expanded'], [390, 650, 'toolbar'], [844, 390, 'landscape'], [390, 430, 'keyboard'], [390, 844, 'restored']]) {
    await page.setViewportSize({ width, height });
    await check(label);
    const sameRow = await header.evaluate(el => {
      const [back, title, stepper] = ['button', 'h1', 'ol'].map(selector => el.querySelector(selector).getBoundingClientRect());
      const center = rect => (rect.top + rect.bottom) / 2;
      return Math.abs(center(back) - center(stepper)) < 2 &&
        Math.abs(center(title) - center(stepper)) < 2 &&
        back.right <= title.left && title.right <= stepper.left;
    });
    assert.ok(sameRow, `${label}: back, title and stepper must fit in one row`);
    await page.locator('.mobile-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await page.evaluate(() => window.scrollTo(0, 100));
    await check(label + ' after scroll');
  }

  // Safari can pan the visual viewport independently of the layout viewport.
  await page.evaluate(() => {
    for (const [key, value] of [['height', 480], ['offsetTop', 42]]) {
      Object.defineProperty(window.visualViewport, key, { configurable: true, value });
    }
    visualViewport.dispatchEvent(new Event('resize'));
    visualViewport.dispatchEvent(new Event('scroll'));
  });
  await check('panned visual viewport');
  if (output) await page.screenshot({ path: join(output, 'field-viewport-panned.png') });
  await page.evaluate(() => {
    delete window.visualViewport.height;
    delete window.visualViewport.offsetTop;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await check('pan restored');
  await page.locator('.mobile-scroll').evaluate(el => { el.scrollTop = 0; });
  if (output) await page.screenshot({ path: join(output, 'field-viewport-mobile.png') });

  await page.getByRole('button',{name:/^ทั้งหมด \d+ สาขา$/}).click();
  await page.locator('#receive-branches button').first().click();
  await page.getByRole('button',{name:'ถัดไป'}).click();
  await page.locator('[aria-current="step"]').filter({hasText:'เช็คสินค้า'}).waitFor();
  await page.locator('.mobile-scroll').evaluate(el=>{el.scrollTop=el.scrollHeight});
  await check('step 2 after scroll');
  await header.locator('[aria-current="step"]').waitFor();
  await page.getByRole('button',{name:'ย้อนกลับ'}).click();
  await page.locator('[aria-current="step"]').filter({hasText:'เลือกสาขา'}).waitFor();
  await page.getByRole('button',{name:'ย้อนกลับ'}).click();
  await page.waitForURL(origin+'/field');
  for(const route of ['transfer','deliver']){
    await page.goto(origin+'/field/'+route);
    await header.getByRole('heading',{name:'เลือกสินค้า',exact:true}).waitFor();
    assert.equal(await header.getByRole('listitem').count(),3);
    await header.locator('[aria-current="step"]').waitFor();
    assert.equal(await page.locator('.mobile-app-nav').count(),0);
  }
  await page.getByRole('button',{name:'ย้อนกลับ'}).click();
  await page.waitForURL(origin+'/field');

  // Installation stays inside the authenticated app, with the same bottom navigation.
  await page.getByRole('link', { name: 'ตั้งค่า', exact: true }).click();
  await page.getByRole('link', { name: 'เพิ่มแอปลงหน้าจอหลัก', exact: true }).click();
  await page.waitForURL('**/install');
  await page.getByRole('heading', { name: 'เปิดใช้งานเหมือนแอปบนมือถือ' }).waitFor();
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-field-app'));
  await check('installation guide');
  assert.equal(await page.getByRole('link', { name: 'ตั้งค่า', exact: true }).getAttribute('aria-current'), 'page');
  await page.locator('.mobile-scroll:visible').evaluate(el => { el.scrollTop = el.scrollHeight; });
  await check('installation guide scrolled');
  if (output) await page.screenshot({ path: join(output, 'install-in-app.png') });
  await page.getByRole('link', { name: 'ตั้งค่า', exact: true }).click();
  await page.getByRole('link', { name: 'เพิ่มแอปลงหน้าจอหลัก', exact: true }).click();
  await page.getByRole('link', { name: 'หน้าโครงการ', exact: true }).click();
  await page.waitForURL(origin + '/');
  // Leaving the app still restores public-page scrolling.
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-field-app'));
  await page.evaluate(() => window.scrollTo({ top: 200, behavior: 'instant' }));
  assert.ok(await page.evaluate(() => scrollY > 0), 'Public page remains scroll locked');
  console.log('Field viewport passed: toolbar resize, rotation, keyboard height, inner scrolling, visual viewport pan and public-page scroll restoration.');
}
