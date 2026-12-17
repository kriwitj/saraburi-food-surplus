import 'server-only';
import { getPool } from './db';
import type { UserProfile } from './types';
import type { ConsoleMeta } from './console-types';
export async function consoleMeta(user:UserProfile):Promise<ConsoleMeta> {
  const pool=getPool(); const district=user.role==='PROVINCE_ADMIN'?null:user.districtId;
  const [districts,subdistricts,communities,branches,users,products]=await Promise.all([
    pool.query('SELECT * FROM districts WHERE ($1::int IS NULL OR id=$1) ORDER BY id',[district]),
    pool.query('SELECT * FROM subdistricts WHERE ($1::int IS NULL OR district_id=$1) ORDER BY name_th',[district]),
    pool.query('SELECT c.*,s.district_id FROM communities c JOIN subdistricts s ON s.id=c.subdistrict_id WHERE ($1::int IS NULL OR s.district_id=$1) ORDER BY c.full_label',[district]),
    pool.query('SELECT * FROM branches WHERE ($1::int IS NULL OR district_id=$1) ORDER BY branch_name',[district]),
    pool.query('SELECT u.id,u.branch_id,u.code,u.full_name,u.role,u.network_affiliation,u.district_id,u.subdistrict_id,u.is_active,c.username FROM users u LEFT JOIN auth_credentials c ON c.user_id=u.id WHERE ($1::int IS NULL OR u.district_id=$1) ORDER BY u.full_name',[district]),
    pool.query('SELECT p.*,ARRAY(SELECT barcode FROM products a WHERE a.merged_into_id=p.id) aliases FROM products p WHERE merged_into_id IS NULL ORDER BY is_verified,product_name')
  ]);
  if (user.role!=='PROVINCE_ADMIN' && !district) return {user,districts:[],subdistricts:[],communities:[],branches:[],users:[],products:products.rows};
  return {user,districts:districts.rows,subdistricts:subdistricts.rows,communities:communities.rows,branches:branches.rows,users:users.rows,products:products.rows};
}
