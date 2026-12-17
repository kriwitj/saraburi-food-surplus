import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import ExcelJS from 'exceljs';
import { hashPassword } from '../src/lib/password.mjs';
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

test('desktop console: RBAC, evidence, stock adjustments/audit, master data, dashboard and official XLSX', {timeout:180000},async()=>{
  try{process.loadEnvFile('.env.local');}catch{/* CI environment */}
  const dbName=`sfs_console_test_${Date.now()}`;const root=new pg.Pool({connectionString:process.env.DATABASE_URL});
  const url=new URL(process.env.DATABASE_URL);url.pathname=`/${dbName}`;
  const origin='http://localhost:3198';let created=false;let pool;let server;let logs='';const password=randomUUID()+'!Aa1';
  try{
    await root.query(`CREATE DATABASE "${dbName}"`);created=true;pool=new pg.Pool({connectionString:url.toString()});
    for(const file of ['db/schema.sql','db/views.sql','db/seed.sql','db/migrations/001-field-use.sql','db/migrations/002-desktop-console.sql','db/migrations/003-transfer-area.sql','db/migrations/004-branch-locations.sql','db/migrations/005-store.sql','db/migrations/006-product-images-quality.sql','db/migrations/007-store-multiple-declarations.sql','db/migrations/008-admin-monitor.sql','db/migrations/009-store-declaration-note.sql'])await pool.query(await readFile(file,'utf8'));
    const ids={field:'22222222-2222-2222-2222-222222222001',sender:'22222222-2222-2222-2222-222222222002',province:'22222222-2222-2222-2222-222222222003',district:randomUUID(),outside:randomUUID()};
    for(const [key,district]of [['district',7],['outside',5]])await pool.query("INSERT INTO users(id,code,full_name,short_name,role,role_label,network_affiliation,district_id,area_label,avatar_char) VALUES($1,$2,$2,$2,'DISTRICT_ADMIN','Admin','จังหวัด',$3,'test','T')",[ids[key],key,district]);
    for(const [name,id]of Object.entries(ids))await pool.query('INSERT INTO auth_credentials(user_id,username,password_hash) VALUES($1,$2,$3)',[id,name,await hashPassword(password)]);
    server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3198'],{env:{...process.env,DATABASE_URL:url.toString(),APP_ORIGIN:origin},windowsHide:true,stdio:['ignore','pipe','pipe']});server.stdout.on('data',v=>logs+=v);server.stderr.on('data',v=>logs+=v);
    let ready=false;for(let i=0;i<100;i++){try{if((await fetch(origin+'/login')).ok){ready=true;break;}}catch{/* starting */}await new Promise(r=>setTimeout(r,250));}assert.ok(ready,logs);
    async function api(path,cookie='',body,method=body===undefined?'GET':'POST'){return fetch(origin+path,{method,headers:{Origin:origin,Cookie:cookie,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});}
    async function json(path,cookie,body,status=200){const r=await api(path,cookie,body);const value=await r.json();assert.equal(r.status,status,`${path}: ${JSON.stringify(value)}\n${logs}`);return value;}
    const cookies={};for(const name of Object.keys(ids)){const r=await api('/api/auth/login','',{username:name,password,desktop:true});const v=await r.json();assert.equal(r.status,200,JSON.stringify(v));assert.equal(v.redirectTo,name==='field'||name==='sender'?'/operations/stock':'/admin/dashboard');cookies[name]=r.headers.get('set-cookie').split(';')[0];}
    assert.equal((await api('/api/console/meta')).status,401);
    assert.equal((await api('/api/console/dashboard',cookies.field)).status,403);
    assert.equal((await api('/api/console/dashboard?districtId=5',cookies.district)).status,403);
    const page=await api('/admin/dashboard',cookies.province);assert.equal(page.status,200);assert.match(await page.text(),/Operations &amp; back-office|ภาพรวมการดำเนินงาน/);
    const fields={start:'2020-01-01',end:'2030-12-31'};const query=new URLSearchParams(fields);
    const meta=await json('/api/console/meta',cookies.province);assert.equal(meta.districts.length,13);
    const reason='ทดสอบแก้ข้อมูลที่บันทึกผิด';
    assert.equal((await api('/api/console/master',cookies.district,{action:'product'})).status,403);
    const saved=await json('/api/console/master',cookies.province,{action:'product',barcode:'885999999001',name:'Desktop test food',categoryId:2,weight:110,verified:false});
    assert.ok(saved.id);
    const branchA='44444444-4444-4444-4444-444444444001';
    assert.equal((await pool.query("SELECT reason FROM audit_logs WHERE entity_type='product' AND entity_id=$1",[saved.id])).rows[0].reason,null);
    const branchUpdate={action:'branch',id:branchA,code:'04521',name:'7-Eleven สาขาดอนพุด',districtId:7,subdistrictId:701,active:true,reason};
    await json('/api/console/master',cookies.province,{...branchUpdate,latitude:14.5,longitude:100.9,googleMapsUrl:'https://www.google.com/maps/search/?api=1&query=14.5%2C100.9'});
    await json('/api/console/master',cookies.province,branchUpdate); // Legacy payload preserves coordinates.
    const branchMeta=(await json('/api/bootstrap',cookies.field)).branches.find(b=>b.id===branchA);
    assert.equal(branchMeta.latitude,14.5);assert.equal(branchMeta.longitude,100.9);assert.ok(branchMeta.googleMapsUrl.startsWith('https://'));
    await json('/api/console/master',cookies.province,{...branchUpdate,latitude:null},400);
    await json('/api/console/master',cookies.province,{...branchUpdate,latitude:91,longitude:100.9},400);
    await json('/api/console/master',cookies.province,{...branchUpdate,googleMapsUrl:'https://evil.example/maps'},400);
    await json('/api/console/master',cookies.field,{...branchUpdate,latitude:14.5,longitude:100.9},403);
    assert.ok((await pool.query("SELECT 1 FROM audit_logs WHERE entity_type='branch' AND entity_id=$1",[branchA])).rowCount);
    const sqlDistance=(await pool.query('SELECT branch_distance_km(0,0,0,1) d,branch_distance_km(NULL,0,0,1) missing')).rows[0];
    assert.ok(Math.abs(sqlDistance.d-111.195)<0.001);assert.equal(sqlDistance.missing,null);
    await assert.rejects(pool.query('UPDATE branches SET latitude=91,longitude=100 WHERE id=$1',[branchA]),e=>e.code==='23514');
    const branchB=(await json('/api/console/master',cookies.province,{action:'branch',code:'DESKTOPTEST',name:'Test second branch',districtId:7,subdistrictId:701,active:true,reason})).id;
    const picture=await sharp({create:{width:30,height:20,channels:3,background:'#008060'}}).png().toBuffer();
    async function photo(cookie,purpose){const form=new FormData();form.set('purpose',purpose);form.set('file',new Blob([picture],{type:'image/png'}),'proof.png');const r=await fetch(origin+'/api/photos',{method:'POST',headers:{Origin:origin,Cookie:cookie},body:form});assert.equal(r.status,201);return(await r.json()).photoUrl;}
    const pickupPhoto=await photo(cookies.field,'pickup');const deliverPhoto=await photo(cookies.field,'delivery');
    const batch=await json('/api/pickups',cookies.field,{branchId:branchA,qualityAcknowledged:true,checkPackaging:true,checkExpiry:true,checkStorage:true,photoUrl:pickupPhoto,idempotencyKey:randomUUID(),items:[{productId:saved.id,quantityPcs:4,expiryDate:'2030-01-01'}]},201);
    const detail=await json(`/api/console/transactions/pickup/${batch.batchId}`,cookies.district);
    const adjust={kind:'pickup',id:batch.batchId,expectedRevision:0,reason,items:[{id:detail.items[0].id,quantity:5,weight:110}]};
    await json('/api/console/adjustments',cookies.district,adjust);
    assert.equal((await api('/api/console/adjustments',cookies.district,adjust)).status,409);
    assert.equal((await api('/api/console/adjustments',cookies.outside,{...adjust,expectedRevision:1})).status,403);
    assert.equal((await api(pickupPhoto,cookies.district)).status,200);assert.equal((await api(pickupPhoto,cookies.outside)).status,404);
    await json('/api/pickups',cookies.field,{branchId:branchB,qualityAcknowledged:true,checkPackaging:true,checkExpiry:true,checkStorage:true,photoUrl:pickupPhoto,idempotencyKey:randomUUID(),items:[{productId:saved.id,quantityPcs:6}]},201);
    const stock=(await json('/api/bootstrap',cookies.field)).myStock;assert.equal(stock.reduce((s,r)=>s+r.quantityPcs,0),11);
    const delivered=await json('/api/deliveries',cookies.field,{communityId:'11111111-1111-1111-1111-111111111001',communityName:'ignored client label',vulnerablePeople:5,households:3,photoUrl:deliverPhoto,idempotencyKey:randomUUID(),items:stock.map((r,i)=>({stockItemId:r.id,quantityPcs:i===0?3:2}))},201);
    const {today}=await json('/api/bootstrap',cookies.field);
    assert.equal(today.pickedUp,11);
    assert.equal(today.delivered,5);
    assert.equal(today.people,5);
    assert.equal(today.households,3);
    const dashboard=await json(`/api/console/dashboard?${query}`,cookies.district);assert.equal(dashboard.totals.pieces,5);assert.equal(dashboard.totals.people,5);assert.equal(dashboard.totals.households,3);assert.equal(dashboard.districts.length,1);assert.equal(Number(dashboard.categories.bakery),550);
    const report=await json(`/api/console/reports?${query}`,cookies.district);assert.equal(report.rows.length,2);assert.equal(report.rows.reduce((s,r)=>s+r.vulnerable_people_count,0),5);assert.equal(report.rows.reduce((s,r)=>s+r.households_count,0),3);
    const outside=await json(`/api/console/reports?${query}`,cookies.outside);assert.equal(outside.rows.length,0);
    for(const group of ['month','district']){const r=await api(`/api/admin/reports/export?${query}&group=${group}`,cookies.district);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/spreadsheetml/);const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await r.arrayBuffer()));const sheet=book.worksheets[0];assert.match(sheet.getCell('I5').text,/กากกาแฟ/);assert.equal(Number(sheet.getCell('O6').value)+Number(sheet.getCell('O7').value),5);assert.equal(sheet.views[0].state,'frozen');}
    assert.equal((await api('/api/admin/reports/export',cookies.field)).status,403);
    const deliveryDetail=await json(`/api/console/transactions/delivery/${delivered.deliveryId}`,cookies.district);assert.ok(deliveryDetail.photos.some(p=>p.purpose==='pickup'));assert.ok(deliveryDetail.photos.some(p=>p.purpose==='delivery'));
    const correction={kind:'delivery',id:delivered.deliveryId,expectedRevision:0,reason,items:deliveryDetail.items.map((r,i)=>({id:r.id,quantity:i===0?r.quantity_pcs-1:r.quantity_pcs,weight:r.weight_per_unit_grams})),communityId:'11111111-1111-1111-1111-111111111002',people:4,households:2};
    await json('/api/console/adjustments',cookies.district,correction);assert.equal((await json('/api/bootstrap',cookies.field)).myStock.reduce((s,r)=>s+r.quantityPcs,0),7);
    assert.equal((await api('/api/console/adjustments',cookies.district,{...adjust,expectedRevision:1})).status,409);
    const audit=(await pool.query('SELECT reason,before_data,after_data FROM audit_logs WHERE entity_id=$1 AND reason IS NOT NULL',[delivered.deliveryId])).rows;assert.equal(audit.length,1);assert.equal(audit[0].reason,reason);
    await assert.rejects(pool.query('UPDATE audit_logs SET reason=$1 WHERE entity_id=$2',['tamper',delivered.deliveryId]),/append-only/);
    const user=(await json('/api/console/master',cookies.province,{action:'user',code:'newstaff',username:'newstaff',fullName:'New real staff',role:'AMPHOE_ADMIN',network:'กำนัน',districtId:7,subdistrictId:701,active:true,password,reason})).id;
    assert.equal((await pool.query('SELECT role FROM users WHERE id=$1',[user])).rows[0].role,'DISTRICT_ADMIN');assert.ok(!(await pool.query("SELECT after_data::text FROM audit_logs WHERE entity_id=$1",[user])).rows.some(r=>r.after_data.includes('password_hash')));
    const activeSession = await api('/api/auth/login','',{username:'newstaff',password});
    assert.equal(activeSession.status,200);
    await json('/api/console/master',cookies.province,{action:'user',id:user,code:'newstaff',username:'newstaff',fullName:'New real staff',role:'AMPHOE_ADMIN',network:'กำนัน',districtId:7,subdistrictId:701,active:false,reason});
    assert.equal((await api('/api/auth/login','',{username:'newstaff',password})).status,401);
    const merged=await json('/api/console/master',cookies.province,{action:'product',barcode:'885999999002',name:'Alias SKU',categoryId:2,weight:110,verified:false,reason});await json('/api/console/master',cookies.province,{action:'merge',sourceId:merged.id,targetId:saved.id,reason});
    assert.ok((await json('/api/bootstrap',cookies.field)).products.find(p=>p.id===saved.id).aliases.includes('885999999002'));
    const csv='barcode,product_name,category_id,default_weight_grams,is_verified\n885999999003,Imported food,1,200,true\n';
    async function importFile(content,name,type){const form=new FormData();form.set('reason',reason);form.set('file',new Blob([content],{type}),name);return fetch(origin+'/api/admin/products/file',{method:'POST',headers:{Origin:origin,Cookie:cookies.province},body:form});}
    const imported=await importFile(csv,'products.csv','text/csv');assert.equal(imported.status,200,await imported.clone().text());
    const exported=await api('/api/admin/products/file?format=xlsx',cookies.province);assert.equal(exported.status,200);const bytes=await exported.arrayBuffer();assert.equal((await importFile(bytes,'products.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')).status,200);
    assert.equal((await importFile(csv.replace(',1,200,',',99,200,'),'invalid.csv','text/csv')).status,400);
    const txs=await json(`/api/console/transactions?${query}&q=Desktop&kind=pickup`,cookies.district);assert.equal(txs.total,0);
    const provincialPhoto=await photo(cookies.province,'pickup');
    const crossBatch=await json('/api/pickups',cookies.province,{branchId:'44444444-4444-4444-4444-444444444002',qualityAcknowledged:true,checkPackaging:true,checkExpiry:true,checkStorage:true,photoUrl:provincialPhoto,idempotencyKey:randomUUID(),items:[{productId:saved.id,quantityPcs:4}]},201);
    const crossStock=(await pool.query('SELECT id FROM user_stock_items WHERE pickup_batch_id=$1',[crossBatch.batchId])).rows[0].id;
    const transfer=await json('/api/stock/transfer',cookies.province,{toUserId:ids.sender,idempotencyKey:randomUUID(),items:[{stockItemId:crossStock,quantityPcs:3}]},201);
    const transferDetail=await json(`/api/console/transactions/transfer/${transfer.transferId}`,cookies.district);assert.equal(transferDetail.transaction.district_id,7);assert.equal((await api(provincialPhoto,cookies.district)).status,200);
    await json('/api/console/adjustments',cookies.district,{kind:'transfer',id:transfer.transferId,expectedRevision:0,reason,items:[{id:transferDetail.items[0].id,quantity:2,weight:110}]});
    assert.equal((await pool.query('SELECT quantity_pcs FROM user_stock_items WHERE id=$1',[crossStock])).rows[0].quantity_pcs,2);
    assert.equal((await json('/api/bootstrap',cookies.sender)).myStock[0].quantityPcs,2);
    const sub=await json('/api/console/master',cookies.province,{action:'subdistrict',id:190799,districtId:7,name:'ต.พื้นที่ทดสอบ',reason});assert.ok(sub.id);
    const community=await json('/api/console/master',cookies.province,{action:'community',subdistrictId:190799,name:'ชุมชนทดสอบ',villageNo:null,latitude:null,longitude:null,active:true,reason});assert.ok(community.id);
    assert.equal((await api('/api/admin/logs',cookies.field)).status,403);
    assert.equal((await api('/api/admin/logs?districtId=5',cookies.district)).status,403);
    const scopedLogs = await json('/api/admin/logs?category=ACTIVITY&branchId='+branchA,cookies.district);
    const pickupLog = scopedLogs.rows.find(row=>row.entity_id===batch.batchId);
    assert.ok(pickupLog);
    assert.ok(scopedLogs.rows.every(row=>row.district_id===7));
    const pickupEvent=(await json('/api/admin/logs?id='+pickupLog.id,cookies.district)).rows[0];
    assert.equal(pickupEvent.action,'CREATE_PICKUP');
    assert.ok(pickupEvent.idempotency_key);
    assert.equal((await api('/api/admin/logs?id='+pickupLog.id,cookies.outside)).status,404);
    const logAudit=(await json('/api/admin/logs?category=AUDIT&q='+batch.batchId,cookies.district)).rows[0];
    const auditEvent=(await json('/api/admin/logs?id='+logAudit.id,cookies.district)).rows[0];
    assert.equal(auditEvent.reason,reason);
    assert.notEqual(auditEvent.before_data.items[0].quantity_pcs,auditEvent.after_data.items[0].quantity_pcs);
    assert.equal(auditEvent.before_data.parent.photo_url,undefined);
    assert.ok((await json('/api/admin/logs?action=SESSION_REVOKED&q='+user,cookies.province)).rows.length);
    assert.equal((await json('/api/admin/logs?action=SESSION_REVOKED&q='+user,cookies.district)).rows.length,0);
    const failed=(await json('/api/admin/logs?category=SECURITY&action=LOGIN_FAILED',cookies.province)).rows[0];
    assert.ok(failed);
    const security=(await json('/api/admin/logs?id='+failed.id,cookies.province)).rows[0];
    assert.equal(security.details.status,401);
    assert.ok(!JSON.stringify(security).includes(password));
    assert.ok((await json('/api/admin/logs?action=UPLOAD_REJECTED',cookies.province)).rows.length);
    const now = new Date();
    const localMinute = date => new Date(date.valueOf()+7*3600000).toISOString().slice(0,16);
    const exportQuery = new URLSearchParams({format:'csv',from:localMinute(new Date(now.valueOf()-3600000)),to:localMinute(now),category:'ACTIVITY'});
    const logExport=await api('/api/admin/logs?'+exportQuery,cookies.district);
    assert.equal(logExport.status,200);
    const logCsv=await logExport.text();
    assert.match(logCsv,/CREATE_PICKUP/);
    assert.match(logCsv,new RegExp(batch.batchId));
    assert.ok(!logCsv.includes('ip_address'));
    assert.equal((await api('/api/admin/logs?format=csv',cookies.district)).status,400);
    const approval={action:'product',id:saved.id,barcode:'885999999001',name:'Desktop test food',categoryId:2,weight:110,verified:true};
    assert.equal((await api('/api/console/master',cookies.province,approval)).status,400);
    await json('/api/console/master',cookies.province,{...approval,reason});
    const noReasonBranch={...branchUpdate,active:false};
    delete noReasonBranch.reason;
    assert.equal((await api('/api/console/master',cookies.province,noReasonBranch)).status,400);
    if(process.env.SFS_PLAYWRIGHT_MODULE){
      await json('/api/console/master',cookies.province,{action:'product',barcode:'885999999004',name:'Pending sidebar product',categoryId:2,weight:100,verified:false});
      const pendingProducts = (await json('/api/console/meta',cookies.province)).products.filter(product => !product.is_verified).length;
      const {chromium}=await import(pathToFileURL(process.env.SFS_PLAYWRIGHT_MODULE).href);
      const browser=await chromium.launch({headless:true,...(process.env.SFS_BROWSER_EXECUTABLE?{executablePath:process.env.SFS_BROWSER_EXECUTABLE}:{})});
      try{
        const context=await browser.newContext({viewport:{width:1600,height:1100}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
        await page.goto(origin+'/login');await page.locator('.app-splash:visible').waitFor({state:'hidden'});await page.getByLabel('ชื่อผู้ใช้',{exact:true}).fill('province');await page.getByLabel('รหัสผ่าน',{exact:true}).fill(password);await page.getByRole('button',{name:'เข้าสู่ระบบ',exact:true}).click();await page.waitForURL('**/admin/dashboard');await page.getByRole('heading',{name:'อาหารที่ส่งมอบ แยก 7 หมวดหมู่'}).waitFor();
        const navigation = page.getByRole('navigation',{name:'เมนู Desktop'});
        assert.deepEqual(await navigation.getByRole('heading').allTextContents(),
          ['ภาพรวมและรายงาน','งานปฏิบัติการ','การตรวจสอบและข้อมูลหลัก']);
        assert.deepEqual(await navigation.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href'))),[
          '/admin/dashboard','/admin/reports',
          '/operations/stock','/operations/receive','/operations/transfer','/operations/deliver','/operations/history',
          '/admin/transactions','/admin/logs','/admin/products','/admin/users','/admin/locations',
        ]);
        await navigation.getByRole('link',{name:new RegExp('สินค้าและบาร์โค้ด.*รอตรวจสอบ '+pendingProducts+' รายการ')}).waitFor();
        assert.equal(await navigation.locator('[aria-current="page"]').getAttribute('href'),'/admin/dashboard');

        await page.setViewportSize({width:1440,height:420});
        const scroll = await navigation.evaluate(el=>{
          el.scrollTop=el.scrollHeight;
          return el.scrollTop;
        });
        assert.ok(scroll>0);
        const mobileShortcut = await page.getByRole('link',{name:'เปิดหน้ามือถือ',exact:true}).boundingBox();
        assert.ok(mobileShortcut && mobileShortcut.y+mobileShortcut.height<=420);
        await page.setViewportSize({width:1600,height:1100});

        const districtContext = await browser.newContext({viewport:{width:1440,height:800}});
        try {
          await districtContext.addCookies([{name:'sfs_session',value:cookies.district.split('=')[1],url:origin}]);
          const districtPage = await districtContext.newPage();
          await districtPage.goto(origin+'/admin/dashboard');
          const districtNav = districtPage.getByRole('navigation',{name:'เมนู Desktop'});
          await districtNav.getByRole('link',{name:'บันทึกเหตุการณ์ระบบ',exact:true}).waitFor();
          assert.equal(await districtNav.getByRole('heading').count(),3);
          assert.equal(await districtNav.getByRole('link',{name:/สินค้าและบาร์โค้ด|ผู้ใช้และสิทธิ์|สาขาและพื้นที่/}).count(),0);
        } finally {
          await districtContext.close();
        }
        await page.getByRole('link',{name:'บันทึกเหตุการณ์ระบบ',exact:true}).click();
        await page.getByRole('heading',{name:'บันทึกเหตุการณ์ระบบ',exact:true,level:2}).waitFor();
        await page.getByLabel('ค้นหา Entity ID หรือรายละเอียด').fill(batch.batchId);
        await page.getByLabel('ประเภท',{exact:true}).selectOption('AUDIT');
        await page.getByRole('button',{name:'ค้นหา',exact:true}).click();
        const auditRow=page.getByRole('row').filter({hasText:'ADMIN_PICKUP_BATCHES'});
        await auditRow.getByRole('button',{name:'เปิด',exact:true}).click();
        const logDialog=page.getByRole('dialog',{name:'รายละเอียดเหตุการณ์'});
        await logDialog.getByText(reason,{exact:true}).waitFor();
        await logDialog.getByRole('columnheader',{name:'ก่อน',exact:true}).waitFor();
        await logDialog.getByRole('button',{name:'ปิด',exact:true}).click();
        await page.getByRole('link',{name:'ภาพรวมการดำเนินงาน',exact:true}).last().click();
        if(process.env.SFS_BROWSER_OUTPUT){await mkdir(process.env.SFS_BROWSER_OUTPUT,{recursive:true});await page.screenshot({path:join(process.env.SFS_BROWSER_OUTPUT,'desktop-dashboard.png')});}
        await page.getByRole('link',{name:'ผู้ใช้และสิทธิ์',exact:true}).click();await page.getByRole('heading',{name:'ผู้ใช้งานและขอบเขตข้อมูล'}).waitFor();await page.getByRole('button',{name:'+ เพิ่มผู้ใช้'}).click();
        await page.getByLabel('รหัสเจ้าหน้าที่ (ไม่ซ้ำ)').fill('ui_staff');await page.getByLabel('ชื่อ Login (a-z, 0-9, . _ -)').fill('ui_staff');await page.getByLabel('ชื่อและนามสกุล').fill('UI test staff');await page.getByLabel('อำเภอรับผิดชอบ (เว้นได้เฉพาะผู้ดูแลจังหวัด)').selectOption('7');await page.getByLabel('รหัสผ่านเริ่มต้น อย่างน้อย 12 ตัวอักษร').fill(password);await page.getByRole('button',{name:'บันทึกข้อมูล',exact:true}).click();await page.getByRole('cell',{name:'UI test staff',exact:true}).waitFor();
        await page.getByRole('button',{name:'เจ้าหน้าที่สถานประกอบการ (7-Eleven)'}).click();
        await page.getByRole('button',{name:'+ เพิ่มผู้ใช้'}).click();
        await page.getByLabel('รหัสเจ้าหน้าที่ (ไม่ซ้ำ)').fill('ui_store');
        await page.getByLabel('ชื่อ Login (a-z, 0-9, . _ -)').fill('ui_store');
        await page.getByLabel('ชื่อและนามสกุล').fill('UI test store');
        await page.getByLabel('สาขา 7-Eleven').selectOption(branchA);
        await page.getByLabel('รหัสผ่านเริ่มต้น อย่างน้อย 12 ตัวอักษร').fill(password);
        
        await page.getByRole('button',{name:'บันทึกข้อมูล',exact:true}).click();
        await page.getByRole('cell',{name:'UI test store',exact:true}).waitFor();
        assert.equal(await page.getByRole('cell',{name:'UI test staff',exact:true}).count(),0);
        await page.getByRole('link',{name:'บันทึกรับอาหาร',exact:true}).click();await page.getByLabel('ยิงบาร์โค้ด',{exact:true}).fill('885999999003');await page.getByLabel('ยิงบาร์โค้ด',{exact:true}).press('Enter');await page.getByLabel('จำนวน Imported food',{exact:true}).waitFor();await page.getByLabel('ยิงบาร์โค้ด',{exact:true}).fill('885999999003');await page.getByLabel('ยิงบาร์โค้ด',{exact:true}).press('Enter');assert.equal(await page.getByLabel('จำนวน Imported food',{exact:true}).inputValue(),'2');
        await page.getByLabel('สาขา 7-Eleven',{exact:true}).selectOption(branchA);for(const label of ['บรรจุภัณฑ์สมบูรณ์','ไม่หมดอายุ / ผ่านเกณฑ์ฉลาก','เก็บรักษาเหมาะสม','รับทราบว่าห้ามส่งต่ออาหารไม่ผ่านเกณฑ์หรือหมดอายุ'])await page.getByLabel(label,{exact:true}).check();
        await page.getByLabel('เลือกไฟล์รูปหลักฐาน',{exact:true}).setInputFiles({name:'proof.png',mimeType:'image/png',buffer:picture});await page.getByText('อัปโหลดรูปหลักฐานแล้ว ✓',{exact:true}).waitFor();
        if(process.env.SFS_BROWSER_OUTPUT)await page.screenshot({path:join(process.env.SFS_BROWSER_OUTPUT,'desktop-receive.png')});
        await page.getByRole('button',{name:'ยืนยันรับเข้าสต็อก',exact:true}).click();await page.getByRole('status').filter({hasText:'บันทึกรายการรับอาหารแล้ว'}).waitFor();
        const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const phone=await mobile.newPage();phone.on('pageerror',e=>errors.push(e.message));await phone.goto(origin+'/login');await phone.locator('.app-splash:visible').waitFor({state:'hidden'});await phone.getByLabel('ชื่อผู้ใช้',{exact:true}).fill('field');await phone.getByLabel('รหัสผ่าน',{exact:true}).fill(password);await phone.getByRole('button',{name:'เข้าสู่ระบบ',exact:true}).click();await phone.waitForURL(origin+'/field');await phone.getByText('คลังสินค้าในมือฉันตอนนี้ (My Stock)',{exact:true}).waitFor();assert.equal(await phone.getByRole('navigation',{name:'เมนู Desktop'}).count(),0);
        await phone.setViewportSize({width:1440,height:800});
        await phone.goto(origin+'/operations/stock');
        const fieldNavigation = phone.getByRole('navigation',{name:'เมนู Desktop'});
        await fieldNavigation.getByRole('heading',{name:'งานปฏิบัติการ'}).waitFor();
        assert.equal(await fieldNavigation.getByRole('heading').count(),1);
        assert.deepEqual(await fieldNavigation.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href'))),[
          '/operations/stock','/operations/receive','/operations/transfer','/operations/deliver','/operations/history',
        ]);
        assert.deepEqual(errors,[]);console.log('Browser verified: desktop Login, dashboard, create-user form, USB-style barcode Enter, real photo upload, receive submission, and mobile layout.');
      }finally{await browser.close();}
    }
    console.log('Verified 7 modules: role/area enforcement, linked evidence access, audited stock-safe corrections, concurrency revision, de-duplicated KPIs, styled monthly/district XLSX, user roles/disable, branch master, product approval/merge/import/export.');
  }finally{
    if(server&&server.exitCode===null){server.kill();await new Promise(r=>{server.once('exit',r);setTimeout(r,3000);});}
    if(pool)await pool.end();if(created){assert.match(dbName,/^sfs_console_test_\d+$/);await root.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1',[dbName]);await root.query(`DROP DATABASE "${dbName}"`);}await root.end();
  }
});
