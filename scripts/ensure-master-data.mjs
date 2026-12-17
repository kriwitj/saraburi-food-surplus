import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';
try { process.loadEnvFile('.env.local'); } catch { /* Docker supplies environment variables. */ }
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
try {
  const {rows}=await pool.query("SELECT COUNT(*) FILTER(WHERE source_ref IS NOT NULL)::int sourced,COUNT(*) FILTER(WHERE id::text NOT LIKE '44444444-4444-4444-4444-44444444400_')::int custom FROM branches");
  if(rows[0].sourced===0&&rows[0].custom===0){
    console.log('Initializing the supplied Saraburi branch and area registry...');
    const result=await promisify(execFile)(process.execPath,['scripts/import-master-data.mjs','--apply','--branches'],{env:process.env,windowsHide:true});
    process.stdout.write(result.stdout);
  }else console.log('Existing branch registry retained; no automatic re-import.');
}finally{await pool.end();}
