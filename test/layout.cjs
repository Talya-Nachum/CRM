const {chromium}=require('playwright'),U='http://127.0.0.1:'+(process.env.PORT||5599),D=process.env.SHOTS;
const sql=async q=>(await fetch(U+'/_sql',{method:'POST',body:q})).json();
(async()=>{const b=await chromium.launch(),x=await b.newContext({viewport:{width:1500,height:900},locale:'he-IL'}),p=await x.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>console.log('ERR',e.message));await p.goto(U);
await p.fill('#le','admin@test.local');await p.fill('#lp','p1');await p.click('#lf button');await p.waitForSelector('#mc');await p.fill('#mc','123456');await p.click('#mf .pri');
const c=(a,v)=>p.locator(`[data-a="${a}"]`+(v!=null?`[data-v="${v}"]`:'')).first().click(),wait=n=>new Promise(r=>setTimeout(r,n)),ok=()=>p.waitForFunction(()=>document.getElementById('sync').textContent=='הכול נשמר');
await p.waitForSelector('nav');await c('go','camps');await c('cgnew');await p.fill('#cg-code','S1');await p.fill('#cg-name','סידור');await c('cgsave');await wait(300);await ok();
await c('go','data');const[fc]=await Promise.all([p.waitForEvent('filechooser'),c('upopen')]);await fc.setFiles(process.env.XL);await c('upgo');await wait(300);await ok();await c('selall');await c('bkopen');await p.fill('#bk-n','הערה כללית.');await c('bkgo');await wait(400);await ok();
await c('go','tiles');await p.locator('.tile').last().click();await p.screenshot({path:D+'/l1.png'});await p.locator('.dt tbody [data-a="open"]').first().click();
const box=s=>p.$$eval(s,l=>l.map(e=>{const r=e.getBoundingClientRect();return[r.top,r.height,r.width].map(Math.round).join('/')}));
console.log('cubes',await box('.a4>.card'),'notes',await box('.a2>.card'),'overflow',await p.evaluate(()=>{const m=document.querySelector('main');return m.scrollWidth-m.clientWidth}));
await p.locator('[data-sb=rem]>summary').click();await p.fill('[data-f="dr.a.rem"]','2027-01-05');await p.fill('[data-f="dr.a.remx"]','לחזור אליו');await p.locator('[data-sb=tm]>summary').click();console.log('still open',await p.locator('[data-sb][open]').count());console.log('cubes open',await box('.a4>.card'));
await p.fill('[data-f="dr.a.notes"]','שיחה טובה');await p.fill('[data-f="dr.a.after"]','היה מצוין');await p.screenshot({path:D+'/l2.png'});await c('save');await wait(400);await ok();
console.log(JSON.stringify(await sql("select data->>'rem' r,data->>'remx' x,data->>'notes' n,data->>'after' a,jsonb_array_length(data->'mn') mn from activities where data->>'remx'<>''")));
for(const w of[1200,820]){await p.setViewportSize({width:w,height:900});await wait(150);console.log(w,'overflow',await p.evaluate(()=>{const m=document.querySelector('main');return m.scrollWidth-m.clientWidth}))}await b.close()})().catch(e=>{console.log('FAIL',e.message.slice(0,500));process.exit(1)})
