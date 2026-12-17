import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import pg from 'pg';
try { process.loadEnvFile('.env.local'); } catch { /* Deployment may supply env. */ }
const apply = process.argv.includes('--apply');
const coordinatesOnly = process.argv.includes('--coordinates-only');
const withBranches = process.argv.includes('--branches');
const branchStatusOnly = process.argv.includes('--branch-status-only');
const data = JSON.parse(await readFile('db/data/master-data.json', 'utf8'));
if (data.districts.length !== 13 || data.subdistricts.length !== 111 || new Set(data.communities.map(c => c.code)).size !== data.communities.length || new Set(data.branches.map(b => b.code)).size !== data.branches.length) throw new Error('Invalid or duplicate master data');
const activeCodes = data.branches.map(branch => branch.code);
const inactiveCodes = data.sources.branches.inactiveCodes ?? [];
if (branchStatusOnly && (coordinatesOnly || withBranches || data.sources.branches.selectionStatus !== 'เปิดใช้งาน'))
  throw new Error('Branch-status-only sync requires the active branch workbook manifest and no other import mode.');
if (inactiveCodes.some(code => activeCodes.includes(code))) throw new Error('A branch has conflicting statuses.');
const summary = branchStatusOnly
  ? { branches: activeCodes.length, inactiveCodes, apply }
  : { districts: data.districts.length, subdistricts: data.subdistricts.length, communities: data.communities.length, branches: withBranches ? data.branches.length : 0, apply };
console.log(JSON.stringify(summary));
if (apply) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL }); const client = await pool.connect();
  try {
    await client.query('BEGIN'); await client.query('SELECT pg_advisory_xact_lock(951062)');
    if (branchStatusOnly) {
      const existing = await client.query('SELECT branch_code FROM branches WHERE branch_code=ANY($1::text[])', [activeCodes]);
      if (existing.rowCount !== activeCodes.length) throw new Error('Some active branch codes are missing. Import the full branch registry first.');
      const result = await client.query(
        'UPDATE branches SET is_active=(branch_code=ANY($1::text[])) WHERE branch_code=ANY($2::text[]) AND is_active IS DISTINCT FROM (branch_code=ANY($1::text[]))',
        [activeCodes, [...activeCodes, ...inactiveCodes]],
      );
      await client.query('COMMIT');
      console.log(`Branch statuses updated for ${result.rowCount} rows.`);
    } else if (coordinatesOnly) {
      let updated=0;
      for(const c of data.communities) {
        const result=await client.query('UPDATE communities SET latitude=COALESCE(latitude,$2),longitude=COALESCE(longitude,$3) WHERE source_ref=$1 AND (latitude IS NULL OR longitude IS NULL)',[`${data.sources.communities.url}#${c.code}`,c.latitude??null,c.longitude??null]);
        updated+=result.rowCount;
      }
      await client.query('COMMIT'); console.log(`Coordinates updated for ${updated} source-linked communities; existing coordinates and names retained.`);
    } else {
    const subIds = new Map();
    for (const d of data.districts) {
      const existing = await client.query('SELECT name_th FROM districts WHERE id=$1', [d.id]);
      if (existing.rows[0] && existing.rows[0].name_th !== `อ.${d.name}`) throw new Error(`District mapping conflict: ${d.id}`);
      await client.query('INSERT INTO districts(id,name_th) VALUES($1,$2) ON CONFLICT(id) DO NOTHING', [d.id, `อ.${d.name}`]);
    }
    for (const s of data.subdistricts) {
      const result = await client.query(`INSERT INTO subdistricts(id,district_id,name_th,source_ref) VALUES($1,$2,$3,$4)
        ON CONFLICT(district_id,name_th) DO UPDATE SET source_ref=EXCLUDED.source_ref RETURNING id`, [Number(s.code), s.districtId, `ต.${s.name}`, data.sources.areas.url]);
      subIds.set(s.code, result.rows[0].id);
    }
    for (const c of data.communities) {
      const hex = createHash('sha256').update(`dopa:${c.code}`).digest('hex');
      const id = `${hex.slice(0,8)}-${hex.slice(8,12)}-5${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
      await client.query(`INSERT INTO communities(id,subdistrict_id,name_th,full_label,source_ref,latitude,longitude) VALUES($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT(id) DO UPDATE SET subdistrict_id=EXCLUDED.subdistrict_id,name_th=EXCLUDED.name_th,full_label=EXCLUDED.full_label,source_ref=EXCLUDED.source_ref,latitude=COALESCE(communities.latitude,EXCLUDED.latitude),longitude=COALESCE(communities.longitude,EXCLUDED.longitude),is_active=TRUE`, [id, subIds.get(c.subdistrictCode), c.name, c.label, `${data.sources.communities.url}#${c.code}`,c.latitude??null,c.longitude??null]);
    }
    // Retain referenced example rows, but remove them from field selectors.
    await client.query("UPDATE communities SET is_active=FALSE WHERE id::text LIKE '11111111-1111-1111-1111-11111111100_' AND source_ref IS NULL");
    await client.query("UPDATE branches SET is_active=FALSE WHERE id::text LIKE '44444444-4444-4444-4444-44444444400_' AND source_ref IS NULL");
    if (withBranches) {
      for (const b of data.branches) await client.query(`INSERT INTO branches(branch_code,branch_name,district_id,subdistrict_id,source_ref,latitude,longitude,google_maps_url,branch_phone)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT(branch_code) DO UPDATE SET branch_name=EXCLUDED.branch_name,district_id=EXCLUDED.district_id,
          subdistrict_id=EXCLUDED.subdistrict_id,source_ref=EXCLUDED.source_ref,is_active=TRUE,
          latitude=COALESCE(branches.latitude,EXCLUDED.latitude),longitude=COALESCE(branches.longitude,EXCLUDED.longitude),
          google_maps_url=COALESCE(branches.google_maps_url,CASE WHEN branches.latitude IS NULL THEN EXCLUDED.google_maps_url END),
          branch_phone=COALESCE(branches.branch_phone,EXCLUDED.branch_phone)`, [
        b.code, `7-Eleven ${b.name}`, b.districtId, subIds.get(b.subdistrictCode),
        `${data.sources.branches.file}#${data.sources.branches.sheet}!A${b.sourceRow}`,
        b.latitude ?? null, b.longitude ?? null, b.googleMapsUrl ?? null, b.phone ?? null,
      ]);
      await client.query('UPDATE branches SET is_active=FALSE WHERE branch_code=ANY($1::text[]) AND is_active', [inactiveCodes]);
    }
    await client.query('COMMIT'); console.log('Import committed; existing transaction history retained.');
    }
  } catch(error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); await pool.end(); }
}
