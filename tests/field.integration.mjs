// Runs only via npm run test:integration. Uses its own temporary database, never the app database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import { hashPassword } from '../src/lib/password.mjs';

test('field workflow: authenticated sessions, photo ownership, roles, retries, stock and logout', { timeout: 120000 }, async () => {
  try { process.loadEnvFile('.env.local'); } catch { /* supplied by CI */ }
  assert.ok(process.env.DATABASE_URL, 'Set DATABASE_URL and build the app first');
  const name = `sfs_field_test_${Date.now()}`;
  const root = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const target = new URL(process.env.DATABASE_URL); target.pathname = `/${name}`;
  const origin = 'http://localhost:3197'; let server; let pool; let created = false; let logs = '';
  const password = randomUUID() + '!Aa1';
  try {
    await root.query(`CREATE DATABASE "${name}"`); created = true;
    pool = new pg.Pool({ connectionString: target.toString() });
    for (const file of ['db/schema.sql','db/views.sql','db/seed.sql','db/migrations/001-field-use.sql','db/migrations/002-desktop-console.sql','db/migrations/003-transfer-area.sql','db/migrations/004-branch-locations.sql','db/migrations/005-store.sql','db/migrations/006-product-images-quality.sql','db/migrations/007-store-multiple-declarations.sql','db/migrations/008-admin-monitor.sql','db/migrations/009-store-declaration-note.sql']) await pool.query(await readFile(file, 'utf8'));
    for (const [suffix, username] of [['001','receiver'],['002','sender'],['003','admin'],['004','other']]) {
      await pool.query('INSERT INTO auth_credentials(user_id,username,password_hash) VALUES($1,$2,$3)', [`22222222-2222-2222-2222-222222222${suffix}`, username, await hashPassword(password)]);
    }
    server = spawn(process.execPath, ['node_modules/next/dist/bin/next','start','-p','3197'], { env: { ...process.env, DATABASE_URL: target.toString(), APP_ORIGIN: origin }, windowsHide: true, stdio: ['ignore','pipe','pipe'] });
    server.stdout.on('data', c => { logs += c; }); server.stderr.on('data', c => { logs += c; });
    let ready = false;
    for (let i = 0; i < 80; i++) {
      try { if ((await fetch(`${origin}/login`)).ok) { ready = true; break; } } catch { /* starting */ }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.ok(ready, `Server did not start: ${logs}`);
    async function api(path, cookie = '', body, method = body === undefined ? 'GET' : 'POST') {
      const headers = { Origin: origin, Cookie: cookie };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      return fetch(origin + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    }
    async function login(username) {
      const res = await api('/api/auth/login','',{ username, password }); assert.equal(res.status,200,await res.text());
      const cookie = res.headers.get('set-cookie'); assert.match(cookie,/HttpOnly/i); assert.match(cookie,/SameSite=Lax/i);
      return cookie.split(';')[0];
    }
    assert.equal((await api('/api/bootstrap')).status,401);
    assert.equal((await fetch(origin+'/api/bootstrap',{headers:{'x-user-id':'22222222-2222-2222-2222-222222222003',Cookie:'sfs_user_id=22222222-2222-2222-2222-222222222003'}})).status,401);
    assert.equal((await api('/api/products')).status,401);
    assert.equal((await api('/api/reports/export')).status,401);
    assert.equal((await api('/api/session','',{userId:'22222222-2222-2222-2222-222222222003'})).status,410);
    assert.equal((await api('/api/auth/login','',{username:'receiver',password:'incorrect'})).status,401);
    const receiver = await login('receiver'); const sender = await login('sender'); const other = await login('other');
    assert.equal((await fetch(origin+'/api/bootstrap',{headers:{Cookie:receiver,'x-sfs-actor-id':'22222222-2222-2222-2222-222222222002'}})).status,409);
    assert.equal((await fetch(origin+'/api/auth/logout',{method:'POST',headers:{Origin:'https://untrusted.example',Cookie:receiver}})).status,403);
    const bootstrap = await (await api('/api/bootstrap',receiver)).json();
    assert.equal(bootstrap.activeUser.code,'userA'); assert.ok(bootstrap.users.every(u => u.districtId===7));
    async function upload(cookie,purpose,buffer,type='image/png') {
      const form = new FormData(); form.set('purpose',purpose); form.set('file',new Blob([buffer],{type}),'evidence.png');
      return fetch(origin+'/api/photos',{method:'POST',headers:{Origin:origin,Cookie:cookie},body:form});
    }
    const picture = await sharp({create:{width:20,height:20,channels:3,background:'#00aa66'}}).png().toBuffer();
    assert.equal((await upload(receiver,'pickup',Buffer.from('<svg/>'),'image/jpeg')).status,400);
    const uploaded = await upload(receiver,'pickup',picture); assert.equal(uploaded.status,201,await uploaded.clone().text());
    const photoUrl = (await uploaded.json()).photoUrl;
    assert.equal((await api(photoUrl,receiver)).status,200); assert.equal((await api(photoUrl,sender)).status,404);
    assert.equal((await api(photoUrl)).status,401);
    const branchId = bootstrap.branches[0].id; const productId = bootstrap.products[0].id;
    const pickup = { branchId, qualityAcknowledged:true,checkPackaging:true,checkExpiry:true,checkStorage:true,photoUrl,idempotencyKey:randomUUID(),items:[{productId,quantityPcs:4}] };
    assert.equal((await api('/api/pickups',sender,pickup)).status,403);
    assert.equal((await api('/api/pickups',receiver,{...pickup,photoUrl:undefined})).status,400);
    assert.equal((await api('/api/pickups',receiver,{...pickup,qualityAcknowledged:undefined})).status,400);
    assert.equal((await pool.query('SELECT count(*)::int n FROM pickup_batches WHERE idempotency_key=$1',[pickup.idempotencyKey])).rows[0].n,0);
    const received = await api('/api/pickups',receiver,pickup); assert.equal(received.status,201,await received.clone().text());
    const dup = await api('/api/pickups',receiver,pickup); assert.equal(dup.status,201);
    assert.equal((await pool.query('SELECT COUNT(*)::int n FROM pickup_batches WHERE idempotency_key=$1',[pickup.idempotencyKey])).rows[0].n,1);
    const concurrent = { ...pickup, idempotencyKey:randomUUID(), noGoodsFlag:true, items:[] };
    const duplicates = await Promise.all([api('/api/pickups',receiver,concurrent), api('/api/pickups',receiver,concurrent)]);
    assert.deepEqual(duplicates.map(r => r.status), [201,201]);
    assert.equal((await pool.query('SELECT COUNT(*)::int n FROM pickup_batches WHERE idempotency_key=$1',[concurrent.idempotencyKey])).rows[0].n,1);
    let stock = (await (await api('/api/bootstrap',receiver)).json()).myStock; assert.equal(stock[0].quantityPcs,4);
    const transfer = {toUserId:'22222222-2222-2222-2222-222222222002',idempotencyKey:randomUUID(),items:[{stockItemId:stock[0].id,quantityPcs:2}]};
    assert.equal((await api('/api/stock/transfer',receiver,{...transfer,toUserId:'22222222-2222-2222-2222-222222222004'})).status,403);
    const transferred = await api('/api/stock/transfer',receiver,transfer); assert.equal(transferred.status,201,await transferred.clone().text());
    const sourceToday=(await (await api('/api/bootstrap',receiver)).json()).today;
    assert.equal(sourceToday.pickedUp,4);
    assert.equal(sourceToday.transferredOut,2);
    assert.equal(sourceToday.transferredIn,0);
    const senderData = await (await api('/api/bootstrap',sender)).json(); assert.equal(senderData.myStock[0].quantityPcs,2);
    assert.equal(senderData.today.pickedUp,0);
    assert.equal(senderData.today.transferredIn,2);
    assert.equal(senderData.today.transferredOut,0);
    const deliveryPhoto = await (await upload(sender,'delivery',picture)).json();
    const community = senderData.communities[0];
    const delivery = { communityId:community.id,communityName:community.fullLabel,vulnerablePeople:2,households:1,photoUrl:deliveryPhoto.photoUrl,idempotencyKey:randomUUID(),items:[{stockItemId:senderData.myStock[0].id,quantityPcs:2}] };
    assert.equal((await api('/api/deliveries',sender,{...delivery,photoUrl})).status,409);
    const delivered = await api('/api/deliveries',sender,delivery); assert.equal(delivered.status,201,await delivered.clone().text());
    assert.equal((await (await api('/api/bootstrap',sender)).json()).myStock.length,0);
    assert.equal('reports' in await (await api('/api/bootstrap',other)).json(),false);
    const history=async(cookie,query='')=>{
      const response=await api('/api/field/history'+query,cookie);
      assert.equal(response.status,200,await response.clone().text());
      return (await response.json()).rows;
    };
    assert.equal((await api('/api/field/history')).status,401);
    assert.equal((await api('/api/field/history?actorId='+bootstrap.activeUser.id,other)).status,400);
    assert.equal((await history(other)).length,0);
    assert.equal((await history(receiver,'?kind=pickup&status=NO_GOODS')).length,1);
    assert.equal((await history(receiver,'?kind=transfer'))[0].incoming,false);
    assert.equal((await history(sender,'?kind=transfer'))[0].incoming,true);
    const drop=(await history(sender,'?status=DELIVERED'))[0];
    assert.equal(drop.place,community.fullLabel);
    assert.equal(drop.pieces,2);
    assert.ok(drop.grams>0&&Date.parse(drop.occurred_at));
    assert.ok((await (await api('/api/reports/export',sender)).text()).includes('กากกาแฟ'));
    const admin=await login('admin');
    assert.deepEqual(await history(admin),[]);
    const otherBranch=(await pool.query('SELECT id FROM branches WHERE district_id<>7 LIMIT 1')).rows[0].id;
    async function shopLogin(username,branchId){
      const res=await api('/api/console/master',admin,{action:'user',username,code:username,fullName:'Test Shop',password,role:'STORE_STAFF',network:'อื่นๆ',districtId:null,subdistrictId:null,active:true,branchId,reason:'ทดสอบการสร้างบัญชีร้าน'});
      assert.ok(res.ok,await res.text());
      return login(username);
    }
    const shop=await shopLogin('store01',branchId);
    const second=await shopLogin('store02',otherBranch);
    for(const path of ['/api/field/history','/api/bootstrap','/api/console/meta','/api/reports/export']){
      assert.equal((await api(path,shop)).status,403,path);
    }
    assert.equal((await api('/api/pickups',shop,pickup)).status,403);
    assert.equal((await api('/api/store',receiver)).status,403);
    const contact={action:'staff',name:'Test staff',phone:'0812345678',active:true};
    const staffId=(await (await api('/api/store',shop,contact)).json()).id;
    assert.ok(staffId);
    assert.equal((await api('/api/store',second,{...contact,id:staffId})).status,404);
    assert.equal((await api('/api/store',shop,{action:'phone',phone:'0811111111',branchId:otherBranch})).status,400);
    const list=async()=> (await (await api('/api/bootstrap',receiver)).json()).branches.find(b=>b.id===branchId).pending;
    const snapshot=async()=> (await list())[0]??null;
    const pending = [];
    for (const mode of ['ITEMIZED','SUMMARY']) {
      const proof=(await (await upload(shop,'declaration',picture)).json()).photoUrl;
      const body={action:'declare',mode,staffId,photoUrl:proof,...(mode==='ITEMIZED'?{items:[{productId,quantityPcs:6},{productId:bootstrap.products[1].id,quantityPcs:1}]}:{total:7})};
      if(!pending.length){
        assert.equal((await api('/api/store',shop,body)).status,400);
        assert.ok((await api('/api/store',shop,{action:'phone',phone:'0812345678'})).ok);
      }
      const created=await api('/api/store',shop,body);
      assert.ok(created.ok,await created.clone().text());
      pending.push({...await created.json(),mode});
      assert.equal((await api('/api/store',shop,body)).status,409);
      assert.equal((await api(proof,second)).status,404);
      assert.equal((await api(proof,other)).status,404);
      assert.equal((await api(proof,receiver)).status,200);
    }
    assert.deepEqual((await list()).map(d=>d.id),pending.map(d=>d.id));
    const spare=(await (await api('/api/store',shop,{...contact,name:'Second contact'})).json()).id;
    const reorderPath='/api/store/staff/reorder';
    const move={expectedIds:[staffId,spare],ids:[spare,staffId]};
    assert.equal((await api(reorderPath,receiver,move,'PATCH')).status,403);
    assert.equal((await api(reorderPath,second,move,'PATCH')).status,409);
    assert.equal((await api(reorderPath,shop,{...move,ids:[spare,spare]},'PATCH')).status,400);
    assert.ok((await api(reorderPath,shop,move,'PATCH')).ok);
    assert.equal((await api(reorderPath,shop,move,'PATCH')).status,409);
    assert.deepEqual((await pool.query('SELECT sort_order FROM branch_staffs WHERE branch_id=$1 ORDER BY sort_order',[branchId])).rows.map(r=>r.sort_order),[1,2]);
    assert.ok((await api('/api/store',shop,{...contact,id:staffId,name:'Renamed',active:false,reason:'ทดสอบปิดผู้ติดต่อ'})).ok);
    const shopInfo=(await (await api('/api/store',shop)).json()).shop;
    assert.equal(shopInfo.staff[0].id,spare);
    assert.equal(shopInfo.history[0].staff_name,'Test staff');
    assert.ok((await api('/api/store',shop,{action:'staff_status',id:staffId,active:true,reason:'ทดสอบเปิดผู้ติดต่อ'})).ok);
    const reenabled=(await (await api('/api/store',shop)).json()).shop.staff.find(p=>p.id===staffId);
    assert.equal(reenabled.staff_name,'Renamed');
    assert.equal(reenabled.is_active,true);
    for(const {id,mode} of [...pending].reverse()){
      const ready=(await list()).find(row=>row.id===id);
      assert.equal(ready.total,7);
      assert.equal(ready.items.length,mode==='ITEMIZED'?2:0);
      const take={...pickup,declarationId:ready.id,idempotencyKey:randomUUID()};
      if(mode==='ITEMIZED'){
        assert.equal((await api('/api/pickups',receiver,{...take,items:[{productId,quantityPcs:7}]})).status,400);
        assert.equal((await snapshot()).id,ready.id);
      }else {
        const edit={action:'edit',id:ready.id,mode:'SUMMARY',total:8,revision:ready.revision};
        assert.equal((await api('/api/store',second,edit)).status,409);
        assert.equal((await api('/api/store',shop,{...edit,photoUrl})).status,400);
        const replacement=(await (await upload(shop,'declaration',picture)).json()).photoUrl;
        assert.ok((await api('/api/store',shop,{...edit,photoUrl:replacement,note:'แก้ไขรูปใบแจ้ง'})).ok);
        const changed=(await (await api('/api/store',shop)).json()).shop.history.find(row=>row.id===ready.id);
        assert.equal(changed.note,'แก้ไขรูปใบแจ้ง');
        assert.equal(changed.photo_url,replacement);
        assert.equal((await api('/api/store',shop,edit)).status,409);
        assert.equal((await api('/api/pickups',receiver,take)).status,409);
        take.declarationRevision=ready.revision+1;
        take.checkStorage=false;
      }
      const results=await Promise.all([take,{...take,idempotencyKey:randomUUID()}].map(b=>api('/api/pickups',receiver,b)));
      assert.deepEqual(results.map(r=>r.status).sort(),[201,409],JSON.stringify(await Promise.all(results.map(r=>r.text()))));
      assert.ok(!(await list()).some(d=>d.id===ready.id));
      assert.equal((await api('/api/store',shop,{action:'edit',id:ready.id,mode:'SUMMARY',total:9,revision:take.declarationRevision??1})).status,409);
      const row=(await pool.query('SELECT * FROM store_declarations WHERE id=$1',[ready.id])).rows[0];
      assert.equal(row.status,mode==='ITEMIZED'?'PICKED_UP':'RETURNED_REJECTED');
      if(mode==='ITEMIZED')assert.equal((await pool.query("SELECT sum(rejected_pcs)::int n FROM store_declaration_items WHERE declaration_id=$1 AND rejection_status='RETURNED_REJECTED'",[ready.id])).rows[0].n,3);
      assert.equal((await pool.query('SELECT coalesce(sum(quantity_pcs),0)::int n FROM user_stock_items WHERE pickup_batch_id=$1',[row.pickup_batch_id])).rows[0].n,mode==='ITEMIZED'?4:0);
    }
    const totals=(await (await api('/api/bootstrap',receiver)).json()).today;
    assert.equal(totals.pickedUp,8,'exclude rejected items, no-goods visits and retries');
    assert.equal(totals.people,0);
    assert.equal(totals.households,0);
    await pool.query("UPDATE stock_transfers SET transferred_at=now()-interval '1 day'");
    assert.equal((await (await api('/api/bootstrap',receiver)).json()).today.transferredOut,0);
    const imageId=(await (await upload(receiver,'product',picture)).json()).imageId;
    const imagePath='/api/products/images/'+imageId;
    assert.equal((await api(imagePath)).status,401);
    assert.equal((await api(imagePath,sender)).status,404);
    const productInput={barcode:'8857777777777',name:'Extra test',weightGrams:118,categoryCode:'bakery',imageId};
    assert.equal((await api('/api/products',sender,productInput)).status,400);
    const added=(await (await api('/api/products',receiver,productInput)).json()).product;
    assert.equal(added.imageId,imageId);
    assert.equal((await api(imagePath,shop)).status,200);
    const update={action:'product',id:added.id,name:added.name,barcode:added.barcode,categoryId:2,weight:118,verified:true,reason:'ทดสอบรูปภาพสินค้ากลาง'};
    assert.ok((await api('/api/console/master',admin,update)).ok);
    assert.equal((await pool.query('SELECT image_id FROM products WHERE id=$1',[added.id])).rows[0].image_id,imageId);
    assert.ok((await api('/api/console/master',admin,{...update,imageId:null})).ok);
    assert.equal((await api(imagePath,shop)).status,404);
    const replacement=(await (await upload(admin,'product',picture)).json()).imageId;
    assert.ok((await api('/api/console/master',admin,{...update,imageId:replacement})).ok);
    if(process.env.SFS_PLAYWRIGHT_MODULE){
      const {verifyShop}=await import('./store.browser.mjs');
      await verifyShop(origin,password,picture,bootstrap.products[0],branchId);
      const batch=(await pool.query('SELECT quality_acknowledged FROM pickup_batches ORDER BY created_at DESC LIMIT 1')).rows[0];
      assert.equal(batch.quality_acknowledged,true);
    }
    assert.equal((await api('/api/auth/logout',receiver,{})).status,200);
    assert.equal((await api('/api/bootstrap',receiver)).status,401);
    // Expired server-side sessions cannot be replayed.
    await pool.query("UPDATE auth_sessions SET expires_at=NOW()-INTERVAL '1 hour'");
    assert.equal((await api('/api/bootstrap',sender)).status,401);
    console.log('Verified login, spoofed identity rejection, CSRF, image validation/ownership, stock workflow, replay, report scope, logout and expiry.');
  } finally {
    if (server && server.exitCode === null) { server.kill(); await new Promise(resolve => { server.once('exit',resolve); setTimeout(resolve,3000); }); }
    if (pool) await pool.end();
    if (created) { assert.match(name,/^sfs_field_test_\d+$/); await root.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1',[name]); await root.query(`DROP DATABASE "${name}"`); }
    await root.end();
  }
});
