import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function verifySplash(page, origin, output) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/');
  assert.equal(await page.locator('.app-splash:visible').count(), 0, 'Landing must never show Splash');
  await page.getByRole('link', { name: 'เข้าใช้งานระบบ', exact: true }).click();
  await page.waitForURL('**/homescreen');
  await page.getByRole('status', { name: 'กำลังเปิด Saraburi Food Surplus' }).waitFor();
  await page.waitForURL(origin + '/login');
  assert.equal(await page.locator('.app-splash:visible').count(), 0, 'Login must not replay Splash');
  await page.goBack();
  await page.waitForURL(origin + '/');
  assert.equal(await page.locator('.app-splash:visible').count(), 0);

  for (const [width, height, view] of [[390, 844, 'field'], [1440, 1000, 'desktop']]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/homescreen?view=' + view, { waitUntil: 'domcontentloaded' });
    const splash = page.getByRole('status', { name: 'กำลังเปิด Saraburi Food Surplus' });
    await splash.waitFor();
    await page.waitForFunction(() => document.querySelector('.app-splash[data-phase="loading"] img')?.naturalWidth > 0);
    const sizes = await splash.evaluate(el => {
      const art = el.querySelector('.app-splash-artwork').getBoundingClientRect();
      return { left: art.left, right: art.right, top: art.top, bottom: art.bottom, width: innerWidth, height: innerHeight };
    });
    assert.ok(sizes.left >= -1 && sizes.right <= sizes.width + 1 && sizes.top >= -1 && sizes.bottom <= sizes.height + 1);
    if (output) await page.screenshot({ path: join(output, `homescreen-${width}.png`) });
    await page.waitForURL(origin + '/login?view=' + view);
    assert.equal(await page.locator('.app-splash:visible').count(), 0);
    assert.equal(await page.locator('#app-content').evaluate(el => el.inert), false);
  }
  await page.goto(origin + '/homescreen?view=invalid&next=https://untrusted.example');
  await page.waitForURL(origin + '/login');
  const manifest = await (await page.request.get(origin + '/manifest.webmanifest')).json();
  assert.equal(manifest.start_url, '/homescreen?view=field');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  let imageFailed = false;
  await page.route('**/_next/image?*', route => {
    if (new URL(route.request().url()).searchParams.get('url') === '/images/load-page-init.jpeg') {
      imageFailed = true; return route.abort();
    }
    return route.continue();
  });
  await page.goto(origin + '/homescreen?view=field');
  await page.waitForURL(origin + '/login?view=field');
  assert.equal(imageFailed, true);
  await page.unroute('**/_next/image?*');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  let releaseImage;
  await page.route('**/_next/image?*', route => {
    if (new URL(route.request().url()).searchParams.get('url') === '/images/load-page-init.jpeg') {
      return new Promise(resolve => { releaseImage = async () => { await route.abort(); resolve(); }; });
    }
    return route.continue();
  });
  await page.goto(origin + '/homescreen?view=field', { waitUntil: 'domcontentloaded' });
  await page.waitForURL(origin + '/login?view=field', { waitUntil: 'domcontentloaded', timeout: 9000 });
  assert.ok(releaseImage, 'Slow resource was intercepted');
  await releaseImage();
  await page.unroute('**/_next/image?*');

  const nojs = await page.context().browser().newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const plain = await nojs.newPage(); await plain.goto(origin + '/homescreen');
    assert.equal(await plain.locator('.app-splash').isVisible(), false);
    assert.ok(await plain.getByRole('link', { name: 'เข้าใช้งานระบบ', exact: true }).isVisible());
    await plain.goto(origin + '/install');
    assert.equal(await plain.getByRole('navigation', { name: 'เมนูปฏิบัติงาน' }).getByRole('link').count(), 5);
    assert.equal(await plain.getByRole('link', { name: 'ตั้งค่า', exact: true }).getAttribute('aria-current'), 'page');
  } finally { await nojs.close(); }
  console.log('Home Screen passed: Landing/Login have no Splash, app-entry path precedes Login, field/desktop routing, back navigation, safe targets, PWA start URL, image failure/timeout and no-JS fallback.');
}
