import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export async function verifyShop(origin, password, picture, product, branchId) {
  const { chromium } = await import(pathToFileURL(process.env.SFS_PLAYWRIGHT_MODULE).href);
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.SFS_BROWSER_EXECUTABLE,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const button = (name) => page.getByRole('button', { name, exact: true });
    async function login(user) {
      await page.goto(origin + '/login?view=field');
      await page.getByLabel('ชื่อผู้ใช้', { exact: true }).fill(user);
      await page.getByLabel('รหัสผ่าน', { exact: true }).fill(password);
      await button('เข้าสู่ระบบ').click();
    }
    async function upload() {
      await page
        .locator('input[type=file][aria-label="เลือกไฟล์รูปหลักฐาน"]:not([disabled])')
        .last()
        .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: picture });
      await page.getByText('อัปโหลดรูปหลักฐานแล้ว ✓').waitFor();
    }
    await login('store01');
    await page.waitForURL('**/store');
    await page.getByText('รับแล้ว มีสินค้าคืน', { exact: true }).waitFor();
    await page.getByText('ส่งคืนทั้งหมด', { exact: true }).waitFor();
    for (const route of ['/field', '/operations/stock', '/admin/users']) {
      await page.goto(origin + route);
      await page.waitForURL('**/store');
    }
    await page.getByRole('link', { name: 'จัดการร้าน' }).click();
    assert.ok(await button('บันทึกแล้ว').isDisabled());
    await page.getByLabel('เบอร์โทรหลักของสาขา').fill('081 234 5678');
    assert.ok(await button('บันทึกแล้ว').isDisabled());
    await page.getByLabel('เบอร์โทรหลักของสาขา').fill('0811111111');
    // Hold a real write while checking feedback without changing the response.
    const gate = Promise.withResolvers();
    await page.route('**/api/store', async (route) => {
      if (route.request().method() === 'POST') await gate.promise;
      await route.continue();
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    try {
      await button('บันทึกเบอร์สาขา').click();
      const saving = page.locator('button[aria-busy="true"]').filter({ hasText: 'กำลังบันทึก' });
      await saving.waitFor();
      assert.ok(await saving.isDisabled());
      assert.equal(await saving.locator('svg').evaluate((el) => getComputedStyle(el).animationName), 'none');
    } finally {
      gate.resolve();
    }
    await page.getByText('บันทึกเบอร์สาขาเรียบร้อยแล้ว', { exact: true }).waitFor();
    assert.ok(await button('บันทึกแล้ว').isDisabled());
    await button('เพิ่มผู้ติดต่อ').click();
    const staffSheet = page.getByRole('dialog', { name: 'เพิ่มผู้ติดต่อ' });
    await staffSheet.getByLabel('ชื่อเจ้าหน้าที่').fill('ผู้ติดต่อทดสอบ');
    await staffSheet.getByLabel('เบอร์โทรเจ้าหน้าที่').fill('0811234567');
    await staffSheet.getByRole('button', { name: 'บันทึกผู้ติดต่อ' }).click();
    await page.getByText('เพิ่มผู้ติดต่อเรียบร้อยแล้ว', { exact: true }).waitFor();
    const handle = button('ลากจัดลำดับ ผู้ติดต่อทดสอบ');
    const sortResponse = page.waitForResponse(
      (r) => r.url().endsWith('/api/store/staff/reorder') && r.request().method() === 'PATCH',
    );
    await handle.focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    assert.ok((await sortResponse).ok());
    await page.getByText('อัปเดตลำดับผู้ติดต่อแล้ว', { exact: true }).waitFor();
    const touch = await page.context().newCDPSession(page);
    const contactList = page.getByRole('list',{name:'ลำดับผู้ติดต่อ'});
    await contactList.getByRole('listitem').last().scrollIntoViewIfNeeded();
    const start = await handle.boundingBox();
    const end = await contactList.getByRole('listitem').last().boundingBox();
    assert.ok(start && end && start.y < end.y);
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    try {
      const x=start.x+start.width/2;
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:start.y+start.height/2}]});
      await page.waitForFunction(()=>document.querySelector('[aria-label="ลากจัดลำดับ ผู้ติดต่อทดสอบ"]')?.getAttribute('aria-pressed')==='true');
      const moved=page.waitForResponse(r=>r.url().endsWith('/api/store/staff/reorder')&&r.request().method()==='PATCH');
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:end.y+end.height/2}]});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      assert.ok((await moved).ok());
    } finally {
      await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false});
      await touch.detach();
    }
    await button('แก้ไข ผู้ติดต่อทดสอบ').click();
    const editContact = page.getByRole('dialog', { name: 'แก้ไขผู้ติดต่อ' });
    await editContact.getByLabel('ชื่อเจ้าหน้าที่').fill('ผู้ติดต่อแก้ไข');
    await editContact.getByRole('button', { name: 'บันทึกผู้ติดต่อ' }).click();
    const switcher = page.getByRole('switch', { name: 'สถานะของ ผู้ติดต่อแก้ไข' });
    await switcher.click();
    const statusSheet = page.getByRole('dialog', { name: 'ปิดใช้งานผู้ติดต่อ' });
    await statusSheet.getByLabel('เหตุผลเปลี่ยนสถานะผู้ติดต่อ').fill('ทดสอบสถานะผู้ติดต่อ');
    await statusSheet.getByRole('button', { name: 'ยืนยัน', exact: true }).click();
    await page.getByText('อัปเดตสถานะผู้ติดต่อแล้ว', { exact: true }).waitFor();
    assert.equal(await switcher.getAttribute('aria-checked'), 'false');
    await page.getByRole('link', { name: 'แจ้งอาหาร', exact: true }).click();
    const storeContact = page.getByLabel('ผู้ติดต่อวันนี้');
    await storeContact.waitFor();
    assert.equal(await page.locator('.mobile-app-nav').count(), 0);
    assert.ok(await storeContact.inputValue());
    const footer = await page.locator('.field-action-bar').boundingBox();
    assert.ok(footer && Math.abs(footer.y + footer.height - 844) < 2);
    await button('ถัดไป').click();
    assert.ok(await button('ถัดไป').isDisabled());
    await button('จำนวนรวม').click();
    await button('เพิ่มจำนวนรวม').click();
    assert.equal(await page.getByLabel('จำนวนชิ้นทั้งหมด').inputValue(), '1');
    await page.getByLabel('จำนวนชิ้นทั้งหมด').fill('5');
    await button('ลดจำนวนรวม').click();
    assert.equal(await page.getByLabel('จำนวนชิ้นทั้งหมด').inputValue(), '4');
    await button('แยกสินค้า').click();
    await page.getByRole('searchbox', { name: 'ค้นหาตามชื่อสินค้า' }).fill(product.name);
    await page
      .getByRole('list', { name: 'ผลค้นหาสินค้า' })
      .getByText(product.name, { exact: true })
      .first()
      .click();
    await page.getByLabel('เลขบาร์โค้ด', { exact: true }).fill(product.barcode);
    await button('ค้นหา').click();
    assert.equal(await page.getByLabel('จำนวน ' + product.name).inputValue(), '2');
    await page.getByLabel('จำนวน ' + product.name).fill('5');
    await button('ล้างสินค้าทั้งหมด').click();
    await page.getByRole('dialog', { name: 'ล้างสินค้าทั้งหมดหรือไม่' }).waitFor();
    await button('ยกเลิก').click();
    await button('ถัดไป').click();
    assert.ok(await button('ยืนยันแจ้งอาหาร').isDisabled());
    await upload();
    const noteField = page.getByLabel('หมายเหตุเพิ่มเติม (ถ้ามี)');
    await noteField.fill('ทดสอบหมายเหตุใบแจ้ง');
    let declarationWrites = 0;
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        request.url().endsWith('/api/store') &&
        request.postDataJSON().action === 'declare'
      )
        declarationWrites++;
    });
    await button('ยืนยันแจ้งอาหาร').click();
    const declarationDialog = page.getByRole('dialog', { name: 'ตรวจสอบก่อนแจ้งอาหาร' });
    await declarationDialog.getByText('5 ชิ้น', { exact: true }).waitFor();
    await button('กลับไปแก้ไข').click();
    await declarationDialog.waitFor({ state: 'detached' });
    assert.equal(declarationWrites, 0);
    assert.equal(await noteField.inputValue(), 'ทดสอบหมายเหตุใบแจ้ง');
    await button('ยืนยันแจ้งอาหาร').click();
    await button('ยืนยันส่งข้อมูล').click();
    await page.waitForURL('**/store');
    await page.getByRole('link', { name: '+ แจ้งอาหารเพิ่มเติม', exact: true }).waitFor();
    await page.getByText('รอเจ้าหน้าที่เข้ารับ', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'แก้ไขใบแจ้ง', exact: true }).click();
    assert.equal(declarationWrites, 1);
    await button('เพิ่ม ' + product.name).click();
    assert.equal(await page.getByLabel('จำนวน ' + product.name).inputValue(), '6');
    await button('ลด ' + product.name).click();
    await button('ถัดไป').click();
    assert.equal(await noteField.inputValue(), 'ทดสอบหมายเหตุใบแจ้ง');
    await page.getByText('ใช้รูปเดิมของใบแจ้ง หรือเลือกรูปใหม่ได้').waitFor();
    await button('บันทึกการแก้ไข').click();
    await button('ยืนยันส่งข้อมูล').click();
    await page.waitForURL('**/store');
    await button('ออกจากระบบ').click();
    await page.waitForURL('**/login');
    await login('receiver');
    await page.waitForURL('**/field');
    await page.goto(origin + '/field/receive');
    await page.locator('#receive-branches button[value="'+branchId+'"]').click();
    await page.getByRole('link', { name: 'โทรสาขา 0811111111' }).waitFor();
    await button('ถัดไป').click();
    assert.ok(await button('ถัดไป').isDisabled());
    await button('ดึงลงตะกร้า').click();
    await button('ล้างสินค้าทั้งหมด').click();
    await page.getByRole('dialog', { name: 'ล้างสินค้าทั้งหมดหรือไม่' }).waitFor();
    await button('ยกเลิก').click();
    await button('-').click();
    await page.getByRole('heading', { name: 'เช็คสินค้า' }).waitFor();
    assert.equal(await page.getByRole('checkbox').count(), 0);
    assert.equal(await page.getByText('วันนี้สาขานี้', { exact: false }).count(), 0);
    await page.getByText('ไม่มีรูป', { exact: true }).first().waitFor();
    await page.getByLabel('เลขบาร์โค้ด', { exact: true }).fill('8857777777777');
    await button('ค้นหา').click();
    await page.getByRole('img', { name: 'รูปสินค้า Extra test' }).waitFor();
    await button('ถัดไป').click();
    await page.getByText('ส่งคืน 1 ชิ้น', { exact: true }).waitFor();
    await page.getByText('สแกนเพิ่มเติม 1 ชิ้น', { exact: true }).waitFor();
    assert.ok(await button('ยืนยันเข้ารับ').isDisabled());
    await upload();
    const note = page.getByPlaceholder(/หมายเหตุเพิ่มเติม/);
    await note.fill('ตรวจสอบยอดแล้ว');
    let posts = 0;
    page.on('request', (r) => {
      if (r.url().endsWith('/api/pickups')) posts++;
    });
    await button('ยืนยันเข้ารับ').click();
    const modal = page.getByRole('dialog', { name: 'ยืนยันคุณภาพอาหาร' });
    await modal.waitFor();
    const confirm = button('ยืนยันและรับเข้า');
    assert.equal(await modal.getByRole('checkbox').count(), 0);
    assert.equal(await modal.getByRole('listitem').count(), 4);
    assert.ok(await confirm.isEnabled());
    await button('กลับไปแก้ไข').click();
    await modal.waitFor({ state: 'detached' });
    await page.getByRole('heading', { name: 'สรุปข้อมูล' }).waitFor();
    assert.equal(await note.inputValue(), 'ตรวจสอบยอดแล้ว');
    assert.ok(await page.getByText('อัปโหลดรูปหลักฐานแล้ว ✓').isVisible());
    await button('ยืนยันเข้ารับ').click();
    await modal.waitFor();
    assert.equal(posts, 0);
    await confirm.click();
    await page.waitForURL('**/field');
    assert.equal(posts, 1);
    const today = page.getByRole('region', { name: 'สรุปวันนี้' });
    await today.getByText('รับจากร้าน 13 ชิ้น · รับโอน 0 ชิ้น').waitFor();
    await page.getByRole('img', { name: 'รูปสินค้า Extra test' }).waitFor();
    await page.route('**/api/products/images/*', (r) => r.fulfill({ status: 404, body: '' }));
    await page.reload();
    await page.getByText('ไม่พบรูป', { exact: true }).first().waitFor();
    await page.getByRole('link', { name: 'ประวัติการทำรายการ' }).click();
    await page.waitForURL('**/field/history');
    await page.getByRole('listitem').filter({ hasText: 'รับเข้าสต็อกแล้ว' }).first().waitFor();
    await page.getByLabel('ประเภท').selectOption('pickup');
    await page.getByLabel('สถานะ').selectOption('NO_GOODS');
    await page.getByRole('listitem').filter({ hasText: 'ไม่มีสินค้า' }).waitFor();
    assert.equal(await page.getByRole('listitem').count(), 1);
    const historyGate = Promise.withResolvers();
    await page.route('**/api/field/history?*', async (route) => {
      await historyGate.promise;
      await route.continue();
    });
    try {
      await page.getByRole('button', { name: 'โหลดประวัติใหม่' }).click();
      const skeleton = page.locator('[data-skeleton="history"]:visible');
      await skeleton.waitFor();
      assert.equal(await skeleton.getAttribute('aria-busy'), 'true');
      assert.equal(
        await skeleton.locator('[aria-hidden="true"]').evaluate((el) => getComputedStyle(el).animationName),
        'none',
      );
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      assert.notEqual(
        await skeleton.locator('[aria-hidden="true"]').evaluate((el) => getComputedStyle(el).animationName),
        'none',
      );
    } finally {
      historyGate.resolve();
    }
    await page.locator('[data-skeleton="history"]').waitFor({ state: 'hidden' });
    await page.goto(origin + '/field/reports');
    await page.waitForURL('**/field/history');
    const { verifyDelivery } = await import('./delivery.browser.mjs');
    await verifyDelivery(page, origin, button, upload);
    assert.deepEqual(errors, []);
    console.log(
      'Store isolation, contact, real image upload, barcode cart and partial pickup verified in browser.',
    );
  } finally {
    await browser.close();
  }
}
