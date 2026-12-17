import assert from 'node:assert/strict';

export async function verifyDelivery(page, origin, button, upload) {
  const requests = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/(deliveries|stock\/transfer)$/.test(r.url()))
      requests.push(r.postDataJSON());
  });
  const next = button('ถัดไป');
  const modal = page.getByRole('dialog', { name: 'ตรวจสอบข้อมูลก่อนส่ง' });
  for (const transfer of [false, true]) {
    await page.goto(origin + (transfer ? '/field/transfer' : '/field/deliver'));
    const row = page.locator('article').first();
    await row.waitFor();
    const plus = row.getByRole('button', { name: /^เพิ่ม/ });
    const minus = row.getByRole('button', { name: /^ลด/ });
    const count = row.locator('output');
    const max = Number((await row.innerText()).match(/มี (\d+) ชิ้น/)[1]);
    assert.ok(await next.isDisabled());
    assert.ok(await minus.isDisabled());
    assert.equal(await count.textContent(), '0');
    for (let i = 0; i < max; i++) await plus.click();
    assert.ok(await plus.isDisabled());
    for (let i = max; i > 1; i--) await minus.click();
    assert.equal(await count.textContent(), '1');
    const name = await row.locator('h3').innerText();
    await next.click();
    await button('ย้อนกลับ').click();
    assert.equal(await count.textContent(), '1');
    await next.click();
    let destination;
    if (transfer) {
      await page.getByRole('radio', { name: 'โอนต่อให้คนส่ง' }).check();
      assert.ok(await next.isDisabled());
      await page.locator('select').selectOption({ index: 1 });
      destination = (await page.locator('option:checked').innerText()).split(' · ')[0];
      await next.click();
      await page.getByText(destination, { exact: true }).waitFor();
    } else {
      assert.ok(await next.isDisabled());
      await page.getByRole('radio', { name: 'กลุ่มเปราะบาง' }).check();
      await next.click();
      await page.locator('select').selectOption({ index: 1 });
      destination = await page.locator('option:checked').innerText();
      await upload();
      for (const label of ['จำนวนคน', 'จำนวนครัวเรือน']) {
        const field = page.getByLabel(label, { exact: true });
        assert.equal(await field.inputValue(), '1');
        for (const invalid of ['', '0', '1.5', '10001']) {
          await field.fill(invalid);
          assert.equal(await field.inputValue(), invalid);
          assert.ok(await button('ยืนยันส่งมอบ').isDisabled());
        }
        await field.fill('2');
      }
    }
    const review = button(transfer ? 'ยืนยันโอนสินค้า' : 'ยืนยันส่งมอบ');
    await review.click();
    await modal.waitFor();
    const summary = await modal.innerText();
    assert.ok(summary.includes(name) && summary.includes(destination) && summary.includes('1 ชิ้น'));
    if (!transfer) assert.ok(summary.includes('2 คน · 2 ครัวเรือน'));
    await button('กลับไปแก้ไข').click();
    await modal.waitFor({ state: 'detached' });
    await review.click();
    await modal.waitFor();
    assert.equal(requests.length, Number(transfer));
    await button('ยืนยันส่งข้อมูล').click();
    await page.waitForURL(transfer ? '**/field' : '**/field/history');
    assert.equal(requests.length, Number(transfer) + 1);
    assert.ok(requests.at(-1).idempotencyKey);
    assert.deepEqual(
      requests.at(-1).items.map((i) => i.quantityPcs),
      [1],
    );
  }
  console.log('Delivery and transfer wizard verified in browser.');
}
