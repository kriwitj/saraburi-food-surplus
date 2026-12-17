import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function verifyFieldAddons(page, origin, output) {
  await page.goto(origin + '/field');
  await page.locator('.app-splash:visible').waitFor({ state: 'hidden' });
  await page.getByText('คลังสินค้าในมือฉันตอนนี้ (My Stock)',{exact:true}).waitFor();
  assert.equal(await page.getByText('อาหารในมือ · 7 หมวดหมู่',{exact:true}).count(),0);
  assert.equal(await page.getByText('จัดการสต็อก (ส่งมอบ / โอนต่อ)', { exact: true }).count(), 0);
  assert.equal(await page.locator('header').getByRole('button', { name: 'ออกจากระบบ' }).count(), 0);
  assert.equal(await page.getByRole('navigation', { name: 'เมนูปฏิบัติงาน' }).getByRole('link').count(), 5);
  if (output) await page.screenshot({ path: join(output, 'stock-compact.png') });

  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch(); const json = await response.json();
    const base = json.branches[0];
    const branch = (n, name, latitude, longitude) => ({
      ...base, id: 'aaaaaaaa-aaaa-4aaa-8aaa-'+String(n).padStart(12,'0'),
      branchCode: String(n), branchName: name, latitude, longitude, googleMapsUrl: null, ready: null, pending: [],
    });
    json.branches = [
      branch(1, 'สาขาทดสอบไกล', 15, 101),
      {...branch(2, 'สาขาทดสอบใกล้', 14.501, 100.901), pending: [{id:'report', total:9, mode:'SUMMARY'}]},
      branch(3, 'สาขาทดสอบไม่มีพิกัด', null, null),
      ...Array.from({length:9},(_,i)=>branch(i+4,'สาขาเพิ่มเติม '+i,15.1+i/10,101)),
    ];
    await route.fulfill({ response, json });
  });
  await page.goto(origin + '/field/receive');
  await page.locator('.app-splash:visible').waitFor({ state: 'hidden' });
  const list = page.locator('#receive-branches');
  const rows = list.getByRole('button');
  await rows.first().waitFor();
  const tabs = page.getByRole('group', {name:'กรองสถานะการแจ้งสินค้า'});
  const reported = tabs.getByRole('button', {name:'แจ้งสินค้าแล้ว 1 สาขา',exact:true});
  const all = tabs.getByRole('button', {name:'ทั้งหมด 12 สาขา',exact:true});
  const unreported = tabs.getByRole('button', {name:'ยังไม่แจ้งสินค้า 11 สาขา',exact:true});
  assert.equal(await reported.getAttribute('aria-pressed'),'true');
  assert.equal(await rows.count(),1);
  assert.match(await rows.first().innerText(),/9 ชิ้น/);
  await all.click();
  assert.equal(await rows.count(),6);
  await page.getByRole('button',{name:'แสดงสาขาถัดไป (+6 สาขา)',exact:true}).click();
  assert.equal(await rows.count(),12);
  await reported.click();
  assert.equal(await rows.count(),1);
  assert.match(await rows.first().innerText(),/9 ชิ้น/);
  await unreported.click();
  assert.equal(await rows.count(),6);
  await all.click();
  await page.evaluate(() => {
    window.__geoCalls = 0; window.__geoMode = 'denied';
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition(success, failure) {
        window.__geoCalls++;
        queueMicrotask(() => window.__geoMode === 'denied' ? failure({ code: 1 }) : success({ coords: { latitude: 14.5, longitude: 100.9, accuracy: 25 } }));
      },
    } });
  });
  assert.equal(await page.evaluate(() => window.__geoCalls), 0, 'Location must not be requested on load');
  await page.getByRole('button', { name: 'สาขาใกล้ฉัน', exact: true }).click();
  await page.getByText('ไม่ได้รับอนุญาตตำแหน่ง ค้นหาหรือเลือกอำเภอได้ตามปกติ', { exact: true }).waitFor();
  const far = rows.filter({hasText:'สาขาทดสอบไกล'});
  await far.click();
  assert.equal(await far.getAttribute('aria-pressed'), 'true');
  await page.evaluate(() => { window.__geoMode = 'success'; });
  await page.getByRole('button', { name: 'สาขาใกล้ฉัน', exact: true }).click();
  await page.getByText('เรียงสาขาที่มีพิกัดจากใกล้ไปไกลแล้ว กรุณาเลือกสาขาที่เข้ารับอาหาร', { exact: true }).waitFor();
  assert.equal(await far.getAttribute('aria-pressed'), 'true', 'GPS must preserve selected branch');
  await page.getByRole('button',{name:'โหลดสถานะสาขาล่าสุด',exact:true}).click();
  await page.getByRole('button',{name:'โหลดสถานะสาขาล่าสุด',exact:true}).waitFor();
  assert.match(await rows.first().innerText(), /00002.*สาขาทดสอบใกล้/s);
  assert.equal(await far.getAttribute('aria-pressed'), 'true', 'Refresh must preserve GPS and selection');
  await far.click();
  assert.ok(await page.getByRole('button',{name:'ถัดไป',exact:true}).isDisabled());
  await rows.first().click();
  assert.ok((await page.getByRole('link', { name: 'เปิด Google Maps' }).getAttribute('href')).includes('14.501%2C100.901'));
  await page.getByLabel('ค้นหาสาขา', { exact: true }).fill('00003');
  await tabs.getByRole('button',{name:'ทั้งหมด 1 สาขา',exact:true}).waitFor();
  await tabs.getByRole('button',{name:'แจ้งสินค้าแล้ว 0 สาขา',exact:true}).click();
  await page.getByRole('button',{name:'ดูทุกสถานะ',exact:true}).click();
  assert.equal(await page.getByLabel('ค้นหาสาขา', { exact: true }).inputValue(),'00003');
  await rows.first().click();
  assert.equal(await page.getByRole('link', { name: 'เปิด Google Maps' }).count(), 0);
  await page.getByLabel('ค้นหาสาขา', { exact: true }).fill('ไม่พบสาขาแน่นอน');
  await page.getByText('ไม่พบสาขาตามตัวกรอง ลองล้างคำค้นหรือเปลี่ยนอำเภอ', { exact: true }).waitFor();
  await page.getByRole('button',{name:'ยกเลิกการเลือก',exact:true}).waitFor();
  await page.getByRole('button',{name:'ล้างตัวกรอง',exact:true}).click();
  assert.equal(await rows.count(),6);
  if (output) await page.screenshot({ path: join(output, 'nearby-branches.png') });
  await page.unroute('**/api/bootstrap');

  await page.getByRole('button',{name:'ย้อนกลับ'}).click();
  await page.getByRole('link', { name: 'ตั้งค่า', exact: true }).click();
  await page.getByRole('heading', { name: 'บัญชีและพื้นที่รับผิดชอบ' }).waitFor();
  assert.ok(await page.getByRole('link', { name: 'เพิ่มแอปลงหน้าจอหลัก', exact: true }).isVisible());
  assert.ok(await page.getByRole('button', { name: 'ออกจากระบบ', exact: true }).isVisible());
  if (output) await page.screenshot({ path: join(output, 'field-settings.png') });
  console.log('Field add-ons passed: compact stock, Settings, opt-in GPS, denied fallback, nearest sorting, stable selection, missing coordinates and map links.');
}

export async function verifyNewProductModal(page, origin) {
  await page.goto(origin + '/field/receive');
  await page.locator('.app-splash:visible').waitFor({ state: 'hidden' });
  await page.getByRole('button',{name:/^ทั้งหมด \d+ สาขา$/}).click();
  await page.locator('#receive-branches button').first().click();
  await page.getByRole('button',{name:'ถัดไป'}).click();
  // Reproduce an HTTP LAN browser: randomUUID is absent, getRandomValues is available.
  await page.evaluate(() => Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: undefined }));
  const barcode = String(Date.now());
  await page.getByLabel('เลขบาร์โค้ด', { exact: true }).fill(barcode);
  await page.getByRole('button', { name: 'ค้นหา', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'เพิ่มสินค้าใหม่เข้าฐานข้อมูล' });
  await dialog.waitFor();
  await dialog.getByLabel('ชื่อสินค้า', { exact: true }).fill('ทดสอบบันทึกแล้วปิดหน้าต่าง');
  await dialog.getByLabel('น้ำหนักสุทธิต่อชิ้น (กรัม)', { exact: true }).fill('120');
  await page.route('**/api/products', route => route.fulfill({ status: 503, json: { error: 'test failure' } }));
  await dialog.getByRole('button', { name: 'บันทึก & เพิ่มลงตะกร้า' }).click();
  await dialog.getByRole('alert').waitFor();
  assert.ok(await dialog.getByRole('button', { name: 'บันทึก & เพิ่มลงตะกร้า' }).isEnabled());
  await page.unroute('**/api/products');
  let refreshes = 0;
  page.on('request', r => { if (r.url().endsWith('/api/bootstrap')) refreshes++; });
  const saved = page.waitForResponse(r => r.url().endsWith('/api/products') && r.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'บันทึก & เพิ่มลงตะกร้า' }).click();
  assert.equal((await saved).status(), 201);
  await dialog.waitFor({ state: 'detached' });
  await page.getByText('ทดสอบบันทึกแล้วปิดหน้าต่าง', { exact: true }).waitFor();
  assert.equal(refreshes, 0, 'Modal closure must not wait for bootstrap refresh');
  await page.getByLabel('เลขบาร์โค้ด', { exact: true }).fill(barcode);
  await page.getByRole('button', { name: 'ค้นหา', exact: true }).click();
  assert.equal(await page.getByRole('dialog').count(), 0, 'Saved product should be found immediately on next scan');
  await page.evaluate(() => { delete crypto.randomUUID; });
  console.log('New product passed: HTTP UUID fallback, visible error/retry, successful POST closes modal, immediate cart insertion and repeat scan.');
}
