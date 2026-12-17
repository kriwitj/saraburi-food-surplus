// Explicit local-only check. Creates/removes one temporary test account, no stock changes.
import assert from 'node:assert/strict';
import https from 'node:https';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID, X509Certificate } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { hashPassword } from '../src/lib/password.mjs';

try { process.loadEnvFile('.env.local'); } catch { /* supplied by caller */ }
process.loadEnvFile('.env.lan-https');
const origin = `https://${process.env.LAN_IP}:${process.env.HTTPS_PORT || 8443}`;
const ca = await readFile('.local-https/saraburi-local-ca.crt');
const certificate = new X509Certificate(ca);
function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { ca, family: 4, timeout: 5000, ...options }, response => {
      assert.equal(response.socket.authorized, true);
      const leaf = new X509Certificate(response.socket.getPeerCertificate().raw);
      const chunks = [];
      response.on('data', data => chunks.push(data));
      response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks), leaf }));
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('HTTPS timed out')));
  });
}
let ready;
for (let attempt = 0; attempt < 30; attempt++) {
  try { const result = await request(origin + '/login'); if (result.status === 200) { ready = result; break; } } catch { /* startup */ }
  await new Promise(resolve => setTimeout(resolve, 500));
}
assert.ok(ready, 'Local HTTPS did not become ready');
assert.equal((await request(`https://localhost:${process.env.HTTPS_PORT || 8443}/login`)).status, 200);
assert.equal((await request(origin + '/manifest.webmanifest')).status, 200);
const download = await fetch(`http://${process.env.LAN_IP}:${process.env.CERT_HTTP_PORT || 8080}/saraburi-local-ca.cer`);
assert.equal(download.status, 200);
assert.deepEqual(Buffer.from(await download.arrayBuffer()), certificate.raw);
const plain = await fetch(`http://${process.env.LAN_IP}:${process.env.CERT_HTTP_PORT || 8080}/login`, { redirect: 'manual' });
assert.equal(plain.status, 302); assert.equal(plain.headers.get('location'), origin + '/login');
console.log('TLS verified against exported CA: IP and localhost SANs, manifest, exact public certificate download and HTTP redirect.');

if (process.env.SFS_PLAYWRIGHT_MODULE) {
  const { chromium } = await import(pathToFileURL(process.env.SFS_PLAYWRIGHT_MODULE).href);
  // TLS was independently validated above. Pin this verified leaf only in the test
  // browser; do not change the computer's trust store or globally ignore TLS errors.
  const pin = createHash('sha256').update(ready.leaf.publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
  const browser = await chromium.launch({ headless: true,
    executablePath: process.env.SFS_BROWSER_EXECUTABLE,
    args: [`--ignore-certificate-errors-spki-list=${pin}`, '--use-fake-device-for-media-stream'],
  });
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const id = randomUUID(); const username = `https_test_${Date.now()}`; const password = randomUUID() + '!Aa1';
  try {
    await pool.query("INSERT INTO users(id,code,full_name,short_name,role,role_label,network_affiliation,district_id,area_label,avatar_char) VALUES($1,$2,'HTTPS temporary test','HTTPS test','RECEIVER','ผู้รับอาหาร','อื่นๆ',7,'ทดสอบ HTTPS','T')", [id, username]);
    await pool.query('INSERT INTO auth_credentials(user_id,username,password_hash) VALUES($1,$2,$3)', [id, username, await hashPassword(password)]);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      permissions: ['camera', 'geolocation'], geolocation: { latitude: 14.5, longitude: 100.9, accuracy: 25 } });
    const page = await context.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/login?view=field');
    await page.locator('.app-splash:visible').waitFor({ state: 'hidden' });
    assert.deepEqual(await page.evaluate(() => ({ secure: isSecureContext, camera: !!navigator.mediaDevices?.getUserMedia, location: !!navigator.geolocation })), { secure: true, camera: true, location: true });
    await page.getByLabel('ชื่อผู้ใช้', { exact: true }).fill(username);
    await page.getByLabel('รหัสผ่าน', { exact: true }).fill(password);
    const login = page.waitForResponse(r => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click();
    assert.equal((await login).status(), 200); await page.waitForURL('**/field');
    const session = (await context.cookies()).find(c => c.name === 'sfs_session');
    assert.ok(session?.secure && session.httpOnly);
    await page.getByRole('link', { name: 'สแกนรับเข้า', exact: true }).click();
    await page.locator('header.mobile-app-header > div > ol [aria-current="step"]').waitFor();
    if (await page.getByRole('button', { name: 'สาขาใกล้ฉัน', exact: true }).isVisible()) {
      await page.getByRole('button', { name: /สาขาใกล้ฉัน|อัปเดตตำแหน่ง/ }).click();
    }
    await page.getByText('เรียงสาขาที่มีพิกัดจากใกล้ไปไกลแล้ว กรุณาเลือกสาขาที่เข้ารับอาหาร', { exact: true }).waitFor();
    await page.getByRole('button',{name:/^ทั้งหมด \d+ สาขา$/}).click();
    await page.locator('#receive-branches button').first().click();
    await page.getByRole('button',{name:'ถัดไป'}).click();
    await page.getByRole('button', { name: 'เปิดกล้องสแกนบาร์โค้ด', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
    await page.getByRole('button', { name: 'ปิดกล้อง', exact: true }).click();
    assert.equal(await page.locator('video').count(), 0);
    // The receive wizard hides bottom navigation until we return to stock.
    await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
    await page.locator('[aria-current="step"]').filter({hasText:'เลือกสาขา'}).waitFor();
    await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click();
    await page.waitForURL('**/field');
    await page.getByRole('link', { name: 'ตั้งค่า', exact: true }).click();
    await page.getByRole('button', { name: 'ออกจากระบบ', exact: true }).click();
    await page.waitForURL('**/login?view=field'); assert.deepEqual(errors, []);
    console.log('HTTPS browser passed: secure context, Login, Secure/HttpOnly cookie, GPS callback, simulated camera stream and logout. Physical iOS/Android trust/permissions still need device testing.');
  } finally {
    await browser.close();
    await pool.query('DELETE FROM auth_sessions WHERE user_id=$1', [id]);
    await pool.query('DELETE FROM auth_credentials WHERE user_id=$1', [id]);
    await pool.query('DELETE FROM login_attempts WHERE attempt_key=$1', [createHash('sha256').update(username).digest('hex')]);
    await pool.query('DELETE FROM users WHERE id=$1 AND code=$2', [id, username]);
    await pool.end();
  }
}
