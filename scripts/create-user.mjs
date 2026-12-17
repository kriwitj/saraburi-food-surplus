import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { z } from 'zod';
import { hashPassword } from '../src/lib/password.mjs';
try { process.loadEnvFile('.env.local'); } catch { /* Env can be supplied externally. */ }
const profile = z.object({
  code: z.string().regex(/^[a-zA-Z0-9._-]{3,40}$/),
  username: z.string().regex(/^[a-z0-9._-]{3,80}$/),
  fullName: z.string().trim().min(2).max(150),
  role: z.enum(['RECEIVER','SENDER','BOTH','DISTRICT_ADMIN','PROVINCE_ADMIN']),
  districtId: z.number().int().min(1).max(13).nullable(),
  network: z.enum(['พชอ.','พชต.','อพม.','ผญบ.','อสม.','รพ.สต.','อบต./เทศบาล','จังหวัด','อื่นๆ'])
});
if (!process.argv[2] || !process.env.DATABASE_URL || !process.env.SFS_INITIAL_PASSWORD || process.env.SFS_INITIAL_PASSWORD.length < 12 || process.env.SFS_INITIAL_PASSWORD.length > 256) throw new Error('Set DATABASE_URL, SFS_INITIAL_PASSWORD (12+ characters), then npm run user:create -- <profile.json>');
const input = profile.parse(JSON.parse(await readFile(process.argv[2],'utf8')));
if (input.role !== 'PROVINCE_ADMIN' && !input.districtId) throw new Error('District is required for field staff');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL }); const client = await pool.connect();
try {
  const passwordHash = await hashPassword(process.env.SFS_INITIAL_PASSWORD);
  await client.query('BEGIN');
  const area = input.districtId ? (await client.query('SELECT name_th FROM districts WHERE id=$1',[input.districtId])).rows[0]?.name_th : 'ทั้งจังหวัด';
  if (!area) throw new Error('District not found');
  const { rows } = await client.query(`INSERT INTO users(code,full_name,short_name,role,role_label,network_affiliation,district_id,area_label,avatar_char)
    VALUES($1,$2,$3,$4,$9,$5,$6,$7,$8) RETURNING id`, [input.code,input.fullName,input.fullName.slice(0,80),input.role,input.network,input.districtId,area,Array.from(input.fullName)[0],input.role]);
  await client.query('INSERT INTO auth_credentials(user_id,username,password_hash) VALUES($1,$2,$3)', [rows[0].id,input.username,passwordHash]);
  await client.query('COMMIT'); console.log('Staff profile and login created. Password was not logged.');
} catch(error) { await client.query('ROLLBACK'); throw error; }
finally { delete process.env.SFS_INITIAL_PASSWORD; client.release(); await pool.end(); }
