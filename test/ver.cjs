const {chromium}=require('playwright'),U='http://127.0.0.1:'+process.env.PORT;
(async()=>{const b=await chromium.launch(),p=await b.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',c=>/Content Security|Refused/.test(c.text())&&console.log('CSP',c.text().slice(0,160)));
await p.goto(U);await p.waitForSelector('#lf');await p.waitForTimeout(4000);console.log('same version, bar:',await p.locator('#nver').count());
let first=1;await p.route(u=>u.pathname=='/',async r=>{const q=await r.fetch(),t=await q.text();if(first){first=0;return r.fulfill({response:q,body:t})}r.fulfill({response:q,body:t.replace(/app\.js\?v=\w+/,'app.js?v=newer')})});
await p.reload();await p.waitForSelector('#nver');console.log('new version, bar:',await p.innerText('#nver'));await b.close()})().catch(e=>{console.log('FAIL',e.message.slice(0,300));process.exit(1)})
