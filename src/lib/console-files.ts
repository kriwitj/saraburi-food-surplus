import 'server-only';
import ExcelJS from 'exceljs';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { getPool } from './db';
import { AuthError } from './auth';
import { requireAdmin } from './console-access';
import type { UserProfile } from './types';
const headers=['barcode','product_name','category_id','default_weight_grams','is_verified'];
export async function productFile(format:string) {
  const rows=(await getPool().query('SELECT barcode,product_name,category_id,default_weight_grams,is_verified FROM products WHERE merged_into_id IS NULL ORDER BY barcode')).rows;
  if(format==='csv') {
    const escape=(v:unknown)=>`"${String(v??'').replace(/^[\s]*[=+@-]/,'\t$&').replaceAll('"','""')}"`;
    return {body:'\uFEFF'+[headers.join(','),...rows.map(r=>headers.map(k=>escape(r[k])).join(','))].join('\r\n'),type:'text/csv; charset=utf-8',extension:'csv'};
  }
  const book=new ExcelJS.Workbook();const sheet=book.addWorksheet('Products');sheet.addRow(headers);for(const r of rows)sheet.addRow(headers.map(k=>r[k]));sheet.getRow(1).font={bold:true};sheet.columns.forEach((c,i)=>c.width=i===1?45:24);
  return {body:new Uint8Array(await book.xlsx.writeBuffer()),type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',extension:'xlsx'};
}
export async function boundedForm(req:Request,max=2*1024*1024) {
  const reader=req.body?.getReader();if(!reader)throw new AuthError('ไม่พบไฟล์',400);
  let size=0;const chunks:Uint8Array[]=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max+65536){await reader.cancel();throw new AuthError('ไฟล์ต้องไม่เกิน 2 MB',413);}chunks.push(value);}
  return new Request(req.url,{method:'POST',headers:{'Content-Type':req.headers.get('content-type')??''},body:Buffer.concat(chunks)}).formData();
}
export async function importProducts(file:File,reason:string,user:UserProfile) {
  requireAdmin(user,true);if(reason.trim().length<8)throw new AuthError('ระบุเหตุผลการนำเข้าอย่างน้อย 8 ตัวอักษร',400);
  if(!file.size||file.size>2*1024*1024)throw new AuthError('ไฟล์ต้องไม่เกิน 2 MB',413);
  const buffer=Buffer.from(await file.arrayBuffer());let raw:unknown[];
  if(file.name.toLowerCase().endsWith('.csv')) {
    try { raw=parse(buffer.toString('utf8'),{columns:true,bom:true,skip_empty_lines:true,trim:true,max_record_size:10000}); }
    catch {throw new AuthError('โครงสร้างไฟล์ CSV ไม่ถูกต้อง',400);}
  }
  else if(file.name.toLowerCase().endsWith('.xlsx')) {
    const book=new ExcelJS.Workbook();
    try {await book.xlsx.load(buffer as never);} catch {throw new AuthError('โครงสร้างไฟล์ XLSX ไม่ถูกต้อง',400);}
    const sheet=book.worksheets[0];if(!sheet)throw new AuthError('ไม่พบชีต',400);
    if(sheet.rowCount>5001)throw new AuthError('รองรับไม่เกิน 5,000 รายการ',400);
    const names=headers.map((_,i)=>String(sheet.getRow(1).getCell(i+1).text));if(names.join(',')!==headers.join(','))throw new AuthError('หัวตารางไม่ตรง กรุณาใช้ไฟล์ Export เป็นแม่แบบ',400);
    raw=[];sheet.eachRow((row,n)=>{if(n>1)raw.push(Object.fromEntries(headers.map((h,i)=>[h,row.getCell(i+1).value])));});
  }else throw new AuthError('รองรับ CSV หรือ XLSX เท่านั้น',400);
  if(!raw.length||raw.length>5000)throw new AuthError('รองรับ 1–5,000 รายการ',400);
  const schema=z.object({barcode:z.union([z.string(),z.number()]).transform(String).pipe(z.string().trim().min(4).max(64)),product_name:z.string().trim().min(1).max(200),category_id:z.coerce.number().int().min(1).max(7),default_weight_grams:z.coerce.number().int().min(1).max(50000),is_verified:z.union([z.boolean(),z.enum(['true','false','TRUE','FALSE','1','0'])]).transform(v=>v===true||v==='true'||v==='TRUE'||v==='1')});
  const rows=raw.map((r,i)=>{const p=schema.safeParse(r);if(!p.success)throw new AuthError(`แถว ${i+2}: ${p.error.issues[0].message}`,400);return p.data;});
  if(new Set(rows.map(r=>r.barcode)).size!==rows.length)throw new AuthError('มีบาร์โค้ดซ้ำในไฟล์',400);
  const c=await getPool().connect();try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(919991)');
    for(const r of rows){const old=(await c.query('SELECT * FROM products WHERE barcode=$1 FOR UPDATE',[r.barcode])).rows[0];if(old?.merged_into_id)throw new AuthError(`บาร์โค้ด ${r.barcode} ถูกรวมแล้ว`,409);
      const result=await c.query('INSERT INTO products(barcode,product_name,category_id,default_weight_grams,is_verified,created_by,verified_by) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(barcode) DO UPDATE SET product_name=EXCLUDED.product_name,category_id=EXCLUDED.category_id,default_weight_grams=EXCLUDED.default_weight_grams,is_verified=EXCLUDED.is_verified,verified_by=EXCLUDED.verified_by,updated_at=NOW() RETURNING *',[r.barcode,r.product_name,r.category_id,r.default_weight_grams,r.is_verified,user.id,r.is_verified?user.id:null]);
      await c.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,before_data,after_data,reason) VALUES($1,'IMPORT_PRODUCT','product',$2,$3,$4,$5)",[user.id,result.rows[0].id,JSON.stringify(old??null),JSON.stringify(result.rows[0]),reason]);}
    await c.query('COMMIT');return {ok:true,count:rows.length};
  }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
