import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn,execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile,mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import pg from 'pg';
import { verifyFieldViewport } from './field-viewport.browser.mjs';
import { verifyFieldAddons, verifyNewProductModal } from './field-addons.browser.mjs';
import { verifySplash } from './splash.browser.mjs';
import { hashPassword } from '../src/lib/password.mjs';

test('public landing, responsive workspace routing and real branch registry', {timeout:180000},async()=>{
  try{process.loadEnvFile('.env.local');}catch{/* CI environment */}
  const db=`sfs_landing_test_${Date.now()}`;const root=new pg.Pool({connectionString:process.env.DATABASE_URL});const url=new URL(process.env.DATABASE_URL);url.pathname=`/${db}`;
  const origin='http://localhost:3199';let pool;let server;let created=false;let logs='';const password=randomUUID()+'!Aa1';
  try{
    await root.query(`CREATE DATABASE "${db}"`);created=true;pool=new pg.Pool({connectionString:url.toString()});
    for(const file of ['db/schema.sql','db/views.sql','db/seed.sql','db/migrations/001-field-use.sql','db/migrations/002-desktop-console.sql','db/migrations/003-transfer-area.sql','db/migrations/004-branch-locations.sql','db/migrations/005-store.sql','db/migrations/006-product-images-quality.sql','db/migrations/007-store-multiple-declarations.sql','db/migrations/008-admin-monitor.sql','db/migrations/009-store-declaration-note.sql'])await pool.query(await readFile(file,'utf8'));
    await promisify(execFile)(process.execPath,['scripts/ensure-master-data.mjs'],{env:{...process.env,DATABASE_URL:url.toString()},windowsHide:true});
    const counts=(await pool.query('SELECT COUNT(*)::int branches,COUNT(DISTINCT branch_code)::int codes,COUNT(DISTINCT district_id)::int districts FROM branches WHERE is_active')).rows[0];assert.deepEqual(counts,{branches:108,codes:108,districts:13});
    await pool.query("INSERT INTO branches(branch_code,branch_name,district_id,is_active) VALUES('1118','Closed branch',1,TRUE)");
    await pool.query("UPDATE branches SET is_active=FALSE WHERE branch_code='1230'");
    await promisify(execFile)(process.execPath,['scripts/ensure-master-data.mjs'],{env:{...process.env,DATABASE_URL:url.toString()},windowsHide:true});
    assert.equal((await pool.query("SELECT is_active FROM branches WHERE branch_code='1230'")).rows[0].is_active,false);
    await promisify(execFile)(process.execPath,['scripts/import-master-data.mjs','--apply','--branch-status-only'],{env:{...process.env,DATABASE_URL:url.toString()},windowsHide:true});
    assert.equal((await pool.query("SELECT is_active FROM branches WHERE branch_code='1118'")).rows[0].is_active,false);
    // Re-import must update the registry rather than duplicating rows.
    await promisify(execFile)(process.execPath,['scripts/import-master-data.mjs','--apply','--branches'],{env:{...process.env,DATABASE_URL:url.toString()},windowsHide:true});assert.equal((await pool.query('SELECT COUNT(*)::int n FROM branches WHERE is_active')).rows[0].n,108);
    for(const [username,id]of [['admin','22222222-2222-2222-2222-222222222003'],['field','22222222-2222-2222-2222-222222222001']])await pool.query('INSERT INTO auth_credentials(user_id,username,password_hash) VALUES($1,$2,$3)',[id,username,await hashPassword(password)]);
    server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3199'],{env:{...process.env,DATABASE_URL:url.toString(),APP_ORIGIN:origin},windowsHide:true,stdio:['ignore','pipe','pipe']});server.stdout.on('data',v=>logs+=v);server.stderr.on('data',v=>logs+=v);
    let ready=false;for(let i=0;i<100;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{/* starting */}await new Promise(r=>setTimeout(r,250));}assert.ok(ready,logs);
    const landing=await fetch(origin+'/');assert.equal(landing.status,200);assert.match(await landing.text(),/เติมรอยยิ้มให้ชุมชน/);assert.equal((await fetch(origin+'/api/console/meta')).status,401);
    const login=await fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username:'admin',password,desktop:true})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
    const meta=await(await fetch(origin+'/api/console/meta',{headers:{Cookie:cookie}})).json();assert.equal(meta.branches.filter(b=>b.is_active).length,108);assert.equal(meta.branches.filter(b=>b.is_active&&b.district_id===7).length,1);
    const mobileLogin=await fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username:'field',password,desktop:false})});assert.equal((await mobileLogin.json()).redirectTo,'/field');
    if(process.env.SFS_PLAYWRIGHT_MODULE){
      const {chromium}=await import(pathToFileURL(process.env.SFS_PLAYWRIGHT_MODULE).href);const browser=await chromium.launch({headless:true,...(process.env.SFS_BROWSER_EXECUTABLE?{executablePath:process.env.SFS_BROWSER_EXECUTABLE}:{})});
      try{
        const context=await browser.newContext();const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
        if(process.env.SFS_BROWSER_OUTPUT)await mkdir(process.env.SFS_BROWSER_OUTPUT,{recursive:true});
        await verifySplash(page,origin,process.env.SFS_BROWSER_OUTPUT);
        for(const [width,height]of [[320,740],[390,844],[768,1024],[1024,900],[1440,1100],[1920,1080]]){
          await page.setViewportSize({width,height});await page.goto(origin+'/');await page.getByRole('heading',{level:1}).waitFor();await page.evaluate(()=>document.fonts.ready);
          const size=await page.evaluate(()=>({viewport:innerWidth,page:document.documentElement.scrollWidth}));assert.ok(size.page<=size.viewport+1,`Horizontal overflow at ${width}px: ${JSON.stringify(size)}`);
          assert.ok(await page.getByRole('link',{name:'เข้าใช้งานระบบ',exact:true}).isVisible());
          if(width===390){await page.getByLabel('เปิดเมนู').click();assert.ok(await page.getByRole('navigation',{name:'เมนูมือถือ'}).isVisible());await page.getByLabel('เปิดเมนู').click();}
          if(process.env.SFS_BROWSER_OUTPUT&&[390,768,1440].includes(width))await page.screenshot({path:join(process.env.SFS_BROWSER_OUTPUT,`landing-${width}.png`)});
        }
        await page.setViewportSize({width:1440,height:1100});await page.goto(origin+'/');await page.getByRole('link',{name:'เข้าสู่ระบบ',exact:true}).click();await page.waitForURL('**/login');await page.locator('.app-splash:visible').waitFor({state:'hidden'});await page.getByLabel('ชื่อผู้ใช้',{exact:true}).fill('admin');await page.getByLabel('รหัสผ่าน',{exact:true}).fill(password);await page.getByRole('button',{name:'เข้าสู่ระบบ',exact:true}).click();await page.waitForURL('**/admin/dashboard');
        await page.getByRole('link',{name:'สาขาและพื้นที่',exact:true}).click();await page.getByRole('heading',{name:'สาขา 7-Eleven และพื้นที่เป้าหมาย'}).waitFor();await page.getByRole('cell',{name:'1230',exact:true}).waitFor();assert.equal(await page.locator('table:visible tbody tr').count(),108);
        await page.getByLabel('ค้นหาทะเบียน',{exact:true}).fill('ดอนพุด');assert.equal(await page.locator('table:visible tbody tr').count(),1);await page.getByLabel('ค้นหาทะเบียน',{exact:true}).fill('');await page.getByLabel('อำเภอรายงาน',{exact:true}).selectOption('7');assert.equal(await page.locator('table:visible tbody tr').count(),1);await page.getByLabel('อำเภอรายงาน',{exact:true}).selectOption('');await page.getByRole('button',{name:'รีเฟรชข้อมูล',exact:true}).click();await page.getByRole('button',{name:'รีเฟรชข้อมูล',exact:true}).waitFor();assert.equal(await page.locator('table:visible tbody tr').count(),108);
        if(process.env.SFS_BROWSER_OUTPUT)await page.screenshot({path:join(process.env.SFS_BROWSER_OUTPUT,'locations-registry.png')});
        await page.goto(origin+'/workspace?view=field');await page.waitForURL('**/field');await page.getByText('คลังสินค้าในมือฉันตอนนี้ (My Stock)',{exact:true}).waitFor();await page.goto(origin+'/receive');await page.waitForURL('**/field/receive');
        const phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const mobile=await phone.newPage();mobile.on('pageerror',e=>errors.push(e.message));await mobile.goto(origin+'/workspace?view=field');await mobile.waitForURL('**/login?view=field');await mobile.locator('.app-splash:visible').waitFor({state:'hidden'});await mobile.getByLabel('ชื่อผู้ใช้',{exact:true}).fill('field');await mobile.getByLabel('รหัสผ่าน',{exact:true}).fill(password);await mobile.getByRole('button',{name:'เข้าสู่ระบบ',exact:true}).click();await mobile.waitForURL('**/field');await mobile.getByText('คลังสินค้าในมือฉันตอนนี้ (My Stock)',{exact:true}).waitFor();await verifyFieldViewport(mobile,origin,process.env.SFS_BROWSER_OUTPUT);await verifyFieldAddons(mobile,origin,process.env.SFS_BROWSER_OUTPUT);await verifyNewProductModal(mobile,origin);await mobile.goto(origin+'/');await mobile.getByRole('heading',{level:1}).waitFor();assert.ok((await mobile.getByRole('heading',{level:1}).innerText()).includes('เติมรอยยิ้มให้ชุมชน'));assert.deepEqual(errors,[]);
        console.log('Browser passed: 6 responsive widths, mobile navigation, public landing with/without session, role routing, legacy field redirects, 108 visible/searchable branches and refresh.');
      }finally{await browser.close();}
    }
    console.log('Registry imported and re-imported: 108 unique active branches across 13 districts. Public landing and authenticated workspaces verified.');
  }finally{
    if(server&&server.exitCode===null){server.kill();await new Promise(r=>{server.once('exit',r);setTimeout(r,3000);});}if(pool)await pool.end();if(created){assert.match(db,/^sfs_landing_test_\d+$/);await root.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1',[db]);await root.query(`DROP DATABASE "${db}"`);}await root.end();
  }
});
