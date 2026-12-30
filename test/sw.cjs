// אחרי ביקור באתר השעות, שום נתון של המערכת לא נשמר במטמון הדפדפן
const {chromium}=require('playwright'),U='http://127.0.0.1:'+process.env.PORT;
(async()=>{const b=await chromium.launch(),x=await b.newContext(),p=await x.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(U+'/CRM/');await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();console.log('hours sw:',await p.evaluate(()=>navigator.serviceWorker.controller?.scriptURL));
await p.goto(U+'/CRM/matov360/');await p.fill('#le','admin@test.local');await p.fill('#lp','p1');await p.click('#lf button');await p.fill('#mc','123456');await p.click('#mf .pri');await p.waitForSelector('nav');
await p.evaluate(()=>fetch(location.origin+'/rest/v1/companies?select=id').catch(()=>0));await p.waitForTimeout(1500);
console.log('crm sw:',await p.evaluate(()=>navigator.serviceWorker.controller?.scriptURL));
const k=await p.evaluate(async()=>{const o=[];for(const c of await caches.keys())for(const r of await(await caches.open(c)).keys())o.push(new URL(r.url).pathname);return o});console.log('cached:',k.join(' '));console.log(k.some(z=>/rest|auth/.test(z))?'LEAK':'no data cached');
await p.goto(U+'/CRM/');await p.goto(U+'/CRM/matov360/');await p.waitForSelector('nav');console.log('second visit:',await p.evaluate(()=>navigator.serviceWorker.controller?.scriptURL));await b.close()})().catch(e=>{console.log('FAIL',e.message);process.exit(1)})
