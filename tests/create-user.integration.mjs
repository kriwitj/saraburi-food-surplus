import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { verifyPassword } from '../src/lib/password.mjs';

test('create-user CLI persists enum role and text label, hashes passwords, rolls back duplicate logins', async () => {
  try { process.loadEnvFile('.env.local'); } catch { /* CI supplies env. */ }
  assert.ok(process.env.DATABASE_URL);
  const name = `sfs_user_test_${Date.now()}`;
  const root = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const url = new URL(process.env.DATABASE_URL); url.pathname = `/${name}`;
  const directory = await mkdtemp(join(tmpdir(),'sfs-user-test-'));
  let pool; let created = false;
  try {
    await root.query(`CREATE DATABASE "${name}"`); created = true;
    pool = new pg.Pool({ connectionString: url.toString() });
    for (const file of ['db/schema.sql','db/seed.sql','db/migrations/001-field-use.sql']) await pool.query(await readFile(file,'utf8'));
    const password = randomUUID() + '!Aa1';
    const env = { ...process.env, DATABASE_URL: url.toString(), SFS_INITIAL_PASSWORD: password };
    const path = join(directory,'profile.json');
    for (const [code, role, districtId] of [['testadmin','PROVINCE_ADMIN',null],['testfield','BOTH',7]]) {
      await writeFile(path,JSON.stringify({code,username:code,fullName:'Test staff',role,districtId,network:'จังหวัด'}));
      const result = await promisify(execFile)(process.execPath,['scripts/create-user.mjs',path],{env,windowsHide:true});
      assert.match(result.stdout,/Staff profile and login created/);
      assert.ok(!result.stdout.includes(password));
      const { rows } = await pool.query('SELECT u.role,u.role_label,u.district_id,c.password_hash FROM users u JOIN auth_credentials c ON c.user_id=u.id WHERE u.code=$1',[code]);
      assert.equal(rows[0].role,role); assert.equal(rows[0].role_label,role); assert.equal(rows[0].district_id,districtId);
      assert.ok(await verifyPassword(password,rows[0].password_hash));
    }
    await writeFile(path,JSON.stringify({code:'rollbackuser',username:'testadmin',fullName:'Duplicate test',role:'BOTH',districtId:7,network:'จังหวัด'}));
    await assert.rejects(promisify(execFile)(process.execPath,['scripts/create-user.mjs',path],{env,windowsHide:true}));
    assert.equal((await pool.query("SELECT 1 FROM users WHERE code='rollbackuser'")).rowCount,0);
  } finally {
    if (pool) await pool.end();
    if (created) { assert.match(name,/^sfs_user_test_\d+$/); await root.query(`DROP DATABASE "${name}"`); }
    await root.end();
    await unlink(join(directory,'profile.json')).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(directory);
  }
});
