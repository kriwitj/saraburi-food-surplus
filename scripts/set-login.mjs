import pg from 'pg';
import { hashPassword } from '../src/lib/password.mjs';
try { process.loadEnvFile('.env.local'); } catch { /* Environment may be supplied. */ }
const [userCode, username] = process.argv.slice(2);
const password = process.env.SFS_INITIAL_PASSWORD;
if (!process.env.DATABASE_URL || !userCode || !/^[a-z0-9._-]{3,80}$/.test(username ?? '') || !password || password.length < 12 || password.length > 256) {
  throw new Error('Set DATABASE_URL and SFS_INITIAL_PASSWORD (12+ characters), then: npm run user:login -- <existing-user-code> <username-lowercase>');
}
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  const hash = await hashPassword(password);
  await client.query('BEGIN');
  const user = await client.query('SELECT id FROM users WHERE code=$1 AND is_active=TRUE', [userCode]);
  if (!user.rows[0]) throw new Error('Active user code not found; create the real staff profile in users first.');
  await client.query(`INSERT INTO auth_credentials(user_id,username,password_hash) VALUES($1,$2,$3)
    ON CONFLICT(user_id) DO UPDATE SET username=EXCLUDED.username,password_hash=EXCLUDED.password_hash,updated_at=NOW()`, [user.rows[0].id, username, hash]);
  await client.query('DELETE FROM auth_sessions WHERE user_id=$1', [user.rows[0].id]);
  await client.query('COMMIT');
  console.log('Login enabled; previous sessions revoked.');
} catch(error) { await client.query('ROLLBACK'); throw error; }
finally { delete process.env.SFS_INITIAL_PASSWORD; client.release(); await pool.end(); }
