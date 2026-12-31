# בונה את האתר האמיתי מתוך מסכי ההדמיה, בלי הנתונים המומצאים
import re,sys,subprocess,os,json
H=os.path.dirname(os.path.abspath(__file__))
MOCK=os.environ.get('MOCK',H+'/src/screens.html');NM=os.environ['NM'];OUT=os.environ.get('OUT',H+'/site')
s=open(MOCK,encoding='utf8').read()
def r(a,b,c=1):
    global s
    if s.count(a)!=c:sys.exit(f'{s.count(a)} != {c}: {a[:110]}')
    s=s.replace(a,b)
def cut(a,b,new,keep=0):
    global s
    i=s.index(a);j=s.index(b,i)+(0 if keep else len(b));s=s[:i]+new+s[j:]
# --- נתונים
cut("const SMP=[","\n","\n")
cut("const US={","S.user=='m';","const US0={a:'מנהל מערכת'},US=new Proxy(US0,{get:(o,k)=>k?o[k]||'לא ידוע':undefined}),REPS=[],ROLE={},adm=()=>ROLE[S.user]=='admin';")
cut("function seed(){","\nreturn{v:21,","function seed(){const co=[],cons=[],camps=[],acts=[];\nreturn{v:21,")
cut("msgs:[{to:'all'","],th:","msgs:[],th:")
r("user:'t',view:'home'","user:'',view:'home'")
r("const C=i=>S.co[i],N=i=>S.cons[i],P=i=>S.camps[i];","""const NC={id:-1,name:'',branch:'',city:'',hp:'',tel:'',notes:''},NN={id:-1,co:-1,name:'',role:'',mob:'',work:'',mail:'',tm:'',conf:'',wa:[],tag:[]},NP={id:-1,name:'',st:'פעיל',reps:[],mgrs:[],script:'',url:'',log:[],prod:'',code:''};
const C=i=>L.by(S.co,i,NC),N=i=>L.by(S.cons,i,NN),P=i=>L.by(S.camps,i,NP),A=i=>L.by(S.acts,i);
const COK=['name','branch','pc','emp','sub','city','region','kind','en','dom','sales','coord','tel','tel2','mob','fax','mail','site','addr','zip','parent','year','hp','mit','code','fu','ctype','est','tag','load','notes','cloud','stor','rev','tmq','usr','teams','o365','zoom','goog'];""")
r("S.acts[a.id]={...a}","Object.assign(A(a.id),a)")
s=re.sub(r"S\.acts\[(i|a\.id|S\.dr\.a\.id)\]",r"A(\1)",s)
r("S.acts[mk(n.id,p.id,u)]","A(mk(n.id,p.id,u))")
r("Object.keys(S.co[0]).map(k=>[k,''])","COK.map(k=>[k,''])")
r("id:S.co.length,","id:L.nid(),");r("code:'AC00'+(8100+S.co.length)}","code:'AC'+(100001+S.co.length)}")
r("id:S.cons.length,","id:L.nid(),",3);r("goCon(S.cons.length-1)","goCon(S.cons.at(-1).id)")
r("id:S.camps.length,","id:L.nid(),")
r("const i=S.acts.length;","const i=L.nid();");r("code:'EV2120'+(10+i)","code:''")
r("S.camps.find(live)?.id??0","S.camps.find(live)?.id??''")
r("REPS[i%4]","REPS[i%REPS.length]");r("REPS[i++%4]","REPS[i++%REPS.length]")
r("P(+c).reps[0]||'d'","P(+c).reps[0]||'a'")
r("S.msgs.push({to:","S.msgs.push({id:L.nid(),to:")
r("const ADMS=()=>['t','m'];","const ADMS=()=>PR.filter(p=>p.active&&p.role=='admin').map(p=>p.code);")
r("CC[c.id%4]","CC[S.camps.indexOf(c)%4]")
r("ar:'d'","ar:'eq'");r("sc:0","sc:''")
s=s.replace(", לא בטריפל סי'","'").replace(",['camp','never','0']]","]")
cut("rms:[{id:1","}],","rms:[],")
r("id:Math.max(0,...S.rms.map(x=>x.id))+1","id:L.nid()")
s=s.replace("S.acts[x.aid]","A(x.aid)")
# --- שמירה, ביטול
r("const mark=()=>{undo=JSON.stringify(S)};","const mark=()=>L.mark();")
r("undo:()=>{S=JSON.parse(undo);toast('הפעולה בוטלה')}","undo:()=>{L.undo();if(S.view=='act'){S.dirty=0;const a=A(S.act);if(a)openAct(a.id);else pop()}}")
r("rdr=1;try{render0()}finally{rdr=0}","rdr=1;try{render0()}finally{rdr=0}L.flush();")
i=s.index("const h=window.claude?.hot");j=s.index("start(h?.data);",i)+len("start(h?.data);");s=s[:i]+"boot();"+s[j:]
r("$('dlg').innerHTML=`<h2>התקשרות חדשה</h2>","if(!S.camps.some(c=>live(c)&&(adm()||inC(c))))return toast('אין קמפיין פעיל שמשויך אלייך');$('dlg').innerHTML=`<h2>התקשרות חדשה</h2>")
# --- כותרת
r("<span>הדמיה, נתונים מומצאים</span>","<span id=\"sync\" role=\"status\"></span>")
r('<label for="who">הצג כמו <select id="who"></select></label>','<span id="me"></span><button data-a="out" class="link">יציאה</button>')
i=s.index("$('who').innerHTML=");j=s.index(";",s.index("US[u]])",i))+1;print('who:',s[i:j][:260]);s=s[:i]+"$('me').textContent=US[S.user];$('sync').textContent=L.syncText();$('sync').className=L.syncCls();"+s[j:]
# --- מה שעוד לא מחובר לא מוצג
# תובנות: רק ממידע אמיתי שיש במערכת, בלי הדוגמאות של ההדמיה
r("'תובנות AI'}`","'תובנות'}`")
i=s.index("const PB={");j=s.index("function ins(a,n,c){");z="</div></section></div>`}";k=s.index(z,j)+len(z)
s=s[:i]+r"""function ins(a,n,c){const sr=(t,k)=>`<small class="${k||''}">(מקור: ${t})</small>`,p=(t,z)=>`<p>${t} ${z}</p>`,row=(l,x)=>`<div><b>${l}</b>${x.join('')||'<p class="mut">עוד אין מידע</p>'}</div>`,last=x=>x.notes?x.notes.split('\n')[0].replace(/^.*?\d\d:\d\d: /,''):'';
const H=S.acts.filter(x=>x.co==c.id&&x.id!=a.id&&(x.status=='בוצע'||x.notes)).sort((x,y)=>y.ua<x.ua?-1:1),M=a.mn||[],m=M.find(x=>/לשאול:/.test(x.t)),q=m?m.t.split(/\n?לשאול:\s*/):null,pain=n.pain||q?.[0].trim(),ask=n.ask||q?.[1]?.trim(),ps=n.pain?'קובץ האקסל, הערכה':'הערת מנהל, הערכה',say=[...(a.notes?[a]:[]),...H].find(x=>x.con==n.id&&last(x)),bad=H.find(x=>STOP(x.type)),mt=H.find(x=>x.type.includes('פגישה')),ot=S.cons.filter(x=>x.co==c.id&&x.id!=n.id),ph=n.mob||n.work||c.tel;
return`<section class="ins" aria-label="תובנות"><div class="row"><h2 class="grow">תובנות על ${esc(c.name)} ועל ${esc(n.name)}</h2><span class="mut">מבוסס רק על המידע שנמצא במערכת</span></div><div class="insg">${row('מה כואב להם',[pain?p(esc(pain),sr(ps,'g')):'',c.notes?p(esc(c.notes),sr('הערות בכרטיס הלקוח')):''])}${row('מה כבר קרה אצלנו',[say?p(esc(last(say)),sr(`${US[say.ub]||''}, ${fd(say.ua)}`)):'',mt?p(`${esc(mt.type)} עם ${esc(N(mt.con).name)}`,sr(`קמפיין ${esc(P(mt.camp).name)}, ${fd(mt.due)}`)):'',bad?p(`<span class="late">${esc(N(bad.con).name)} סומן "${esc(bad.type)}"</span>`,sr(fd(bad.ua))):'',H.length||say?'':p(adm()?'עוד לא דיברנו עם החברה הזאת.':'אין שיחות קודמות ביומן שלך.',sr('היסטוריית ההתקשרויות'))])}${row('איך כדאי לפנות',[ask?p('כדאי לשאול: "'+esc(ask)+'"',sr(ps,'g')):'',c.branch||n.role?p([n.role&&'תפקיד: '+esc(n.role),c.branch&&'ענף: '+esc(c.branch)].filter(Boolean).join('. '),sr('כרטיס הלקוח')):'',!n.mob&&ph?p('אין נייד. אפשר להתקשר ל-<bdi dir="ltr">'+esc(ph)+'</bdi>',sr('כרטיס הלקוח')):'',ot.length?p('יש עוד אנשי קשר בחברה: '+esc(ot.slice(0,3).map(x=>x.name+(x.role?', '+x.role:'')).join('; ')),sr('אנשי קשר')):''])}</div></section></div>`}"""+s[k:]
cut("const wlog=","\n",open(H+'/src/inforu.js',encoding='utf8').read())
cut("function bwa(){","\n","");cut("const TPL=","\n","")
cut("const li=[...n.wa]","</div>`}\n","return wpan(a,n,p,ro,hd)}\n")
r("bwopen:()=>{if(","bwopen:()=>{if(S.wb)return 1;if(");r("S.cm=null;S.bw={t:0}},bwx:()=>{S.bw=null}","S.cm=null;S.bw={t:0}},bwx:()=>{if(S.wb)return 1;S.bw=null}")
cut("bwgo:()=>","\n","""bwgo:()=>{if(S.wb)return 1;const ok=bwl().filter(x=>!x.no),t=tpc(S.bw.t);if(!ok.length||!t)return 1;wsend({acts:ok.map(x=>x.a.id),tpl:t.id},d=>{if(!d.res){toast(wer(d.err));return}mark();for(const x of d.res)if(x.id&&x.st>0)alog(S.acts.find(a=>a.id==x.act),['נשלח וואטסאפ מרוכז, תבנית "'+t.name+'"']);if(S.bw)S.bw.res=d.res;S.ds=[];L.flush()});return 1},
wakey:()=>{const{m,go}=wal(),u=$('wau').value.trim(),t=$('wat').value.trim();if(!u||!t){toast('צריך למלא שם משתמש וטוקן');return 1}m.b=1;m.e='';L.inforu({a:'setkey',u,t}).then(d=>{m.b=0;if(d.ok){m.k=1;toast('וואטסאפ מחובר');go()}else m.e=wer(d.err);render()});return 1},watl:()=>{wal().go()},wats:v=>{wsv(v,true);return 1},watx:v=>{wsv(v,false);return 1},\n""")
r("const wait=f=>S.cons.filter(n=>n.wa.length&&!n.wa[n.wa.length-1].o).map(n=>S.acts.find(a=>a.con==n.id&&f(a))).filter(Boolean);","const wait=f=>S.cons.filter(n=>L.wt(n.id)).map(n=>{const k=L.wt(n.id).act;return S.acts.find(a=>a.id==k&&f(a))||S.acts.find(a=>a.con==n.id&&f(a))}).filter(Boolean);")
r("l=n.wa.at(-1);return`<button class=\"wr\"","l=L.wt(n.id);return`<button class=\"wr\"")
r(",sea:'חיפוש בסימלס'}",",...(adm()?{sea:'חיפוש בסימלס'}:{})}");r("if(S.tab=='sea')b=seam(c);","if(S.tab=='sea'&&adm())b=seam(c);");cut("const smco=","function bedit(L){",open(H+'/src/seamless.js',encoding='utf8').read(),1)
cut("smgo:()=>","\n","""smgo:()=>{sms();return 1},smk2:()=>{S.sm.k=2;S.sm.e=''},smkey:()=>{const m=S.sm,i=$('smkey'),k=i.value.trim();if(!k){toast('צריך להדביק את המפתח');return 1}m.b='k';m.e='';L.seamless({a:'setkey',key:k}).then(d=>{m.b='';if(d.ok){m.k=1;toast('סימלס מחובר')}else m.e=ser(d.err);if(S.sm==m)render()})},smm:()=>{sms(1);return 1},smo:v=>{const m=S.sm,x=m.r[+v];m.b=x.id;m.e='';L.seamless({a:'reveal',id:x.id,name:x.n+', '+x.c}).then(d=>{m.b='';if(d.err)m.e=x.n+': '+ser(d.err);else{const P=d.p.ph.map(p=>({t:L.tel(p.t),m:p.m})),mb=P.find(p=>p.m)||P.find(p=>/^05/.test(p.t));m.dt[x.id]={mob:mb?.t||'',work:P.find(p=>p!=mb)?.t||'',mail:d.p.mail}}if(S.sm==m)render()})},\n""")
cut("smc:()=>","\n","""smc:()=>{const c=S.cd,x=S.sm.r[0],e={en:x.c,site:x.dom,emp:/^[0-9,]+$/.test(x.size)?+x.size.replace(/,/g,''):'',year:x.year,city:/[a-z]/i.test(x.city)?'':x.city};let k=0;for(const f in e)if(!c[f]&&e[f]){c[f]=e[f];k++}S.tab='gen';toast(k?k+' שדות ריקים מולאו. לחיצה על שמור תשמור אותם.':'אין שדות ריקים שסימלס יודע למלא')},\n""")
cut("smadd:v=>","\n","""smadd:v=>{const m=S.sm,x=m.r[+v],o=m.dt[x.id];if(smh(C(S.coId),x,o)){toast('איש הקשר הזה כבר קיים בחברה');return 1}mark();S.cons.push({id:L.nid(),code:'',co:S.coId,name:x.n,role:x.r,grp:m.g||L.grp(x.r),mob:o.mob,work:o.work,mail:o.mail,tm:'',tmd:'',tmb:'',conf:'',cfd:'',cfb:'',wa:[],tag:['סימלס'],cr:day(0),pain:'',ask:''});toast(x.n+' נוסף לאנשי הקשר של החברה',1)},\n""")
cut("reply:()=>{","\n","\n")
cut("send:v=>{","\n","""send:v=>{if(S.wb||S.dirty)return 1;const a=S.dr.a,f=v=='free',t=tpc(S.tpl),x=S.wt.trim();if(f&&!x){toast('צריך לכתוב הודעה');return 1}wsend({acts:[a.id],...(f?{txt:x}:{tpl:t.id})},d=>{const q=d.res?.[0];if(!q)toast(wer(d.err));else if(q.no)toast('לא נשלח: '+WNO[q.no]);else if(q.st==1){if(f)S.wt='';toast('ההודעה נשלחה')}else toast(WS[q.st]+(q.err?': '+q.err:''))});return 1},\n""")
# --- אקסל
r("return SMP.map(x=>{const k=x[3]+x[4],","return S.up.rows.map(x=>{const k=x[3]+'|'+x[4]+(x[4]?'':x[7]),")
r("(n.name==x[4]||n.mob&&n.mob==x[7]))};","(x[4]&&n.name==x[4]||n.mob&&n.mob==x[7]))};");i=s.index("const ncd=()=>");s=s[:i]+"const ncd=()=>'';"+s[s.index("\n",i):]
r("S.co.push(c)}","const e=x[10];Object.assign(c,{emp:e.emp,pc:e.pc,region:e.region,en:e.en,site:e.site,addr:e.addr,tel:e.ctel});S.co.push(c)}else{const e=x[10];for(const[k,v]of[['branch',x[1]],['city',x[2]],['emp',e.emp],['pc',e.pc],['region',e.region],['en',e.en],['site',e.site],['addr',e.addr],['tel',e.ctel]])if(!c[k]&&v)c[k]=v}")
r("co:c.id,name:x[4],role","co:c.id,name:x[4]||'ללא שם',role")
r("mob:x[7],work:'',mail:''","mob:x[7],work:x[10].work,mail:x[10].mail,pain:'',ask:''")
r("n.pain=x[8];n.ask=x[9]","for(const[k,v]of[['role',x[5]],['mob',x[7]],['work',x[10].work],['mail',x[10].mail]])if(!n[k]&&v)n[k]=v")
r("const t=S.up.t.trim();if(!t)","const t=S.up.t.trim();const okn=chk().filter(UP).length;if(!okn){toast('אין רשומות לטעינה');return 1}if(!t)")
r("upopen:()=>{const d=new Date();S.up={t:'טריפל '+p2(d.getDate())+'.'+p2(d.getMonth()+1)};S.res=null}","upopen:()=>{const i=document.createElement('input');i.type='file';i.accept='.xlsx,.csv';i.onchange=async()=>{const f=i.files[0];if(!f)return;try{const p=await L.parse(f);S.up={...p,file:f.name,t:p.tag};S.res=null;S.view='data';render()}catch(e){console.error(e);toast(e.message=='nohp'?'לא מצאתי בקובץ עמודה של ח.פ.':'לא הצלחתי לקרוא את הקובץ. צריך קובץ xlsx או csv.')}};i.click();return 1}")
r("בקובץ <bdi>חברות_לדוגמה.xlsx</bdi> יש ${r.length} רשומות.","בקובץ <bdi>${esc(m.file)}</bdi> יש ${r.length} רשומות.<br>זיהיתי את העמודות: ${m.cols.map(k=>L.KN[k]).join(', ')}.${m.skip.length?`<br><span class=\"late\">לא ייטענו עמודות שלא זיהיתי: ${esc(m.skip.join(', '))}.</span>`:''}<br>")
r("'TAG','הערה אישית','הכאב המשוער'],r.map","'TAG','הערה אישית'],r.map");r("</td><td class=\"wrap\">${esc(x[8])}</td>","</td>")
r("<td>${x[3]}</td>","<td>${esc(x[3])}</td>");r("<bdi dir=\"ltr\">${x[7]}</bdi>","<bdi dir=\"ltr\">${esc(x[7])}</bdi>")
# --- משתמשות, הורדה לאקסל, כניסה
r("${nv('reports','דוחות')}","${nv('reports','דוחות')}${nv('wat','וואטסאפ')}${nv('users','משתמשות')}")
r("reports:'chart-column'}","reports:'chart-column',users:'user',wat:'whatsapp'}")
r("['data','camps','reports'].includes(S.view)","['data','camps','reports','users','wat'].includes(S.view)")
r("campv,reports};","campv,reports,users,wat};")
i=s.index("function reports(){");j=s.index("return`",i);k=s.index("<h1",j)
s=s[:k]+"<span style=\"order:9\">${btn('xl','הורדת כל ההתקשרויות לאקסל','sec')}</span>"+s[k:]
r("function reports(){","""const UE={email:'המייל לא תקין.',name:'חסר שם.',exists:'המייל הזה כבר קיים ברשימה למטה.',auth:'אין הרשאה לפעולה הזאת.'},NU={n:'',m:'',r:'rep',b:0,e:'',res:null},numsg=r=>`שלום ${r.name},\\nזאת הכניסה שלך למטוב 360:\\n${location.origin+location.pathname}\\nמייל: ${r.email}\\nסיסמה: ${r.pw}\\n\\nלפני הכניסה מתקינים בטלפון את האפליקציה Google Authenticator. בכניסה הראשונה יופיע ריבוע על המסך: פותחים את האפליקציה, לוחצים על +, סורקים את הריבוע ומקלידים את 6 הספרות.`;
const nuf=()=>{const u=S.nu??={...NU},r=u.res;return r?`<div class="bks"><p><b class="ok1">${esc(r.name)} יכולה להיכנס.</b> הסיסמה מוצגת רק עכשיו, אז כדאי להעתיק ולשלוח לה.</p><p>מייל: <bdi>${esc(r.email)}</bdi><br>סיסמה: <b dir="ltr" id="nupw">${esc(r.pw)}</b></p><div class="row">${btn('nucp','העתקת ההודעה אליה','pri')}${btn('nux','סיימתי','sec')}</div></div>`:`<div class="imf"><label>שם<input id="nun" data-f="nu.n" value="${esc(u.n)}"></label><label>דואר אלקטרוני<input id="num" type="email" dir="ltr" data-f="nu.m" value="${esc(u.m)}"></label><label>תפקיד<select id="nur" data-f="nu.r">${opt([['rep','נציגה'],['admin','אדמין']],u.r)}</select></label></div><div class="row" style="margin:12px 0 20px">${btn('nuadd',u.b?'רגע...':'+ הוספת משתמשת','pri','',!!u.b)}${u.e?`<span class="late" role="alert">${esc(u.e)}</span>`:''}</div>`};
const nugo=async(q,name)=>{const u=S.nu??={...NU};u.b=1;u.e='';render();const d=await L.users(q);u.b=0;if(d.err)u.e=UE[d.err]||'זה לא הצליח כרגע. כדאי לנסות שוב.';else{u.res={...d,name};u.n=u.m='';u.r='rep';try{setPR(await L.profiles())}catch{}}render()};
const users=()=>`<div class="card"><h1>משתמשות</h1><p class="mut" style="margin:4px 0 14px">כותבים שם ומייל, והסיסמה נוצרת לבד.</p>${nuf()}${tbl(['שם','דואר אלקטרוני','תפקיד','מצב',''],PR.map(p=>{const me=p.code==S.user;return`<tr><td>${me?esc(p.name):`<input id="un-${p.code}" value="${esc(p.name)}" aria-label="שם">`}</td><td>${esc(p.email)}</td><td>${me?'אדמין':`<select id="ur-${p.code}" aria-label="תפקיד">${opt([['rep','נציגה'],['admin','אדמין']],p.role)}</select>`}</td><td><span class="st ${p.active?'s1':''}">${p.active?'פעילה':'ממתינה לאישור'}</span></td><td>${me?'':btn('usave',p.active?'שמירה':'אישור ושמירה','pri',p.code)+(p.active?(p.role=='rep'?btn('upass','סיסמה חדשה','sec',p.code):'')+btn('uoff','חסימה','sec',p.code):'')}</td></tr>`}).join(''))}</div>`;
function reports(){""")
r("once:v=>{S.ed=v;","""out:async()=>{await L.flush();if((S.dirty||L.pending())&&!confirm('יש שינויים שלא נשמרו. לצאת בכל זאת?'))return 1;S.dirty=0;await L.sb.auth.signOut({scope:'local'});location.reload();return 1},
nuadd:()=>{const u=S.nu;if(!u.n.trim()||!u.m.trim()){u.e='צריך למלא שם ומייל.';return}nugo({a:'add',name:u.n,email:u.m,role:u.r},u.n.trim());return 1},upass:v=>{const p=PR.find(x=>x.code==v);if(!confirm('ליצור סיסמה חדשה ל'+p.name+'? הסיסמה הישנה תפסיק לעבוד.'))return 1;nugo({a:'pass',code:v},p.name);return 1},nux:()=>{S.nu=null},nucp:()=>{navigator.clipboard.writeText(numsg(S.nu.res)).then(()=>toast('ההודעה הועתקה. עכשיו מדביקים אותה בוואטסאפ או במייל.'),()=>toast('הדפדפן לא אפשר להעתיק'));return 1},
usave:v=>{const p=PR.find(x=>x.code==v),name=$('un-'+v).value.trim().replace(/[<>&"]/g,'');if(!name){toast('חסר שם');return 1}upd(p,{name,role:$('ur-'+v).value,active:true});return 1},uoff:v=>{upd(PR.find(x=>x.code==v),{active:false});return 1},
xl:()=>{const h=['קוד','קמפיין','לקוח','ח.פ.','קוד איש קשר','איש קשר','תפקיד','נייד','דואר אלקטרוני','נציגה','פעילות','סטטוס','תאריך לביצוע','שעה','מנהל מכירות','מועד תיאום הפגישה','הערות','הערות אחרי פגישה','הערות מנהל','עודכן בתאריך','עודכן על ידי'];L.excel(h,S.acts.map(a=>{const n=N(a.con),c=C(a.co);return[a.code,P(a.camp).name,c.name,c.hp,n.code||'',n.name,n.role,n.mob,n.mail,US[a.rep],a.type,a.status,fd(a.due),a.time,a.mgr,fd(a.set),a.notes,a.after,(a.mn||[]).map(m=>US[m.by]+' '+fdt(m.at)+': '+m.t).join('\\n'),fdt(a.ua),US[a.ub]]}),'מטוב 360 '+day(0)+'.xlsx').then(()=>toast('הקובץ ירד'),e=>{console.error(e);toast('ההורדה נכשלה')});return 1},
once:v=>{S.ed=v;""")
r("boot();","""let PR=[];const setPR=l=>{PR=l;REPS.length=0;for(const p of l){US0[p.code]=p.name||p.email;ROLE[p.code]=p.active?p.role:'';if(p.active&&p.role=='rep')REPS.push(p.code)}};
const upd=async(p,x)=>{const ok=await L.setProfile(p.id,x);setPR(await L.profiles());toast(ok?'נשמר':'השמירה נכשלה');render()};
const login=(m='')=>{document.body.classList.add('out');$('app').innerHTML=`<main class="lgn"><form id="lf" class="card"><h1>כניסה למטוב 360</h1><label>דואר אלקטרוני<input id="le" type="email" dir="ltr" autocomplete="username" required></label><label>סיסמה<input id="lp" type="password" dir="ltr" autocomplete="current-password" required></label><p class="late" role="alert">${esc(m)}</p><button class="pri">כניסה</button></form></main>`;$('lf').addEventListener('submit',async e=>{e.preventDefault();const b=$('lf').querySelector('button');b.disabled=true;b.textContent='נכנסת...';const q=await L.sb.auth.signInWithPassword({email:$('le').value.trim(),password:$('lp').value});if(q.error){login(q.error.status==400?'הדואר או הסיסמה לא נכונים.':'אין חיבור כרגע. כדאי לנסות שוב.')}else{localStorage.setItem('m360-t',Date.now());boot()}})};
const DAY30=30*864e5,known=()=>{const k=S.uid&&localStorage.getItem('m360-d-'+S.uid);if(!k||k=='0')return 0;let t=+localStorage.getItem('m360-s-'+S.uid);if(!t)localStorage.setItem('m360-s-'+S.uid,t=Date.now());return t},over=()=>{const k=known();return k?Date.now()-k>DAY30:Date.now()-(+localStorage.getItem('m360-t')||Date.now())>5*36e5};
const idle=()=>{let l=0;const t=()=>{if(Date.now()-l>2e4){l=Date.now();localStorage.setItem('m360-t',l)}};t();for(const e of['pointerdown','keydown','wheel'])document.addEventListener(e,()=>{if(!over())t()},{capture:true,passive:true});setInterval(async()=>{if(!over())return;if(S.dirty)save();await L.flush();if(L.pending())return;S.dirty=0;await L.sb.auth.signOut({scope:'local'});location.reload()},3e4)};
const second=async()=>{const M=L.sb.auth.mfa,al=await M.getAuthenticatorAssuranceLevel();if(al.error)throw al.error;const{data:{session:se}}=await L.sb.auth.getSession(),dk='m360-d-'+se.user.id,rem=async()=>{const q=await L.sb.rpc('trust_add');if(!q.error&&q.data){localStorage.setItem(dk,q.data);localStorage.setItem('m360-s-'+se.user.id,Date.now())}};if(al.data.currentLevel=='aal2'){if(!localStorage.getItem(dk))await rem();return 1}const dt=localStorage.getItem(dk);if(dt&&dt!='0'){const q=await L.sb.rpc('trust_use',{t:dt});if(q.error)throw q.error;if(q.data===true)return 1;localStorage.removeItem(dk)}const f=await M.listFactors();if(f.error)throw f.error;let fid=f.data.totp.find(x=>x.status=='verified')?.id,qr='';if(!fid){for(const x of f.data.all||[])if(x.status!='verified')await M.unenroll({factorId:x.id});const e=await M.enroll({factorType:'totp',friendlyName:'matov360',issuer:'Matov 360'});if(e.error)throw e.error;fid=e.data.id;qr=`<p>כניסה ראשונה: מחברים את הטלפון, פעם אחת בלבד.</p><ol><li>מתקינים בטלפון את האפליקציה Google Authenticator או Microsoft Authenticator.</li><li>לוחצים שם על הוספה או על +, וסורקים את הריבוע הזה.</li><li>מקלידים כאן את 6 הספרות שמופיעות באפליקציה.</li></ol><img id="qr" alt="קוד לסריקה באפליקציה" src="${esc(e.data.totp.qr_code)}"><details><summary>אי אפשר לסרוק?</summary><p>מקלידים באפליקציה את המפתח: <bdi dir="ltr">${esc(e.data.totp.secret)}</bdi></p></details>`}
$('app').innerHTML=`<main class="lgn"><form id="mf" class="card"><h1>${qr?'חיבור הטלפון':'קוד מהטלפון'}</h1>${qr||'<p>מקלידים את 6 הספרות שמופיעות עכשיו באפליקציה בטלפון.</p>'}<label>קוד בן 6 ספרות<input id="mc" inputmode="numeric" autocomplete="one-time-code" maxlength="7" dir="ltr" required></label><label class="chk" style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" id="md" checked style="width:auto;margin:0">להישאר מחוברת במחשב הזה 30 יום</label><p class="late" role="alert"></p><button class="pri">אישור</button><button type="button" id="mx" class="link">חזרה לכניסה</button></form></main>`;$('mc').focus();$('mx').addEventListener('click',async()=>{await L.sb.auth.signOut({scope:'local'});login()});
return new Promise(ok=>$('mf').addEventListener('submit',async e=>{e.preventDefault();const a=$('mf').querySelector('[role=alert]');a.textContent='';const q=await M.challengeAndVerify({factorId:fid,code:$('mc').value.replace(/[^0-9]/g,'')});if(q.error){a.textContent=/fetch/i.test(q.error.message)?'אין חיבור כרגע. כדאי לנסות שוב.':'הקוד לא נכון. מקלידים את הקוד שמופיע עכשיו.';$('mc').value='';$('mc').focus()}else{if($('md').checked)await rem();else localStorage.setItem(dk,'0');ok(1)}}))};
// באותה כתובת יושב אתר אחר שרץ ברקע ושומר עותק של כל מה שנטען. לא טוענים שום נתון לפני שהוא מנותק מהעמוד הזה.
const alone=async()=>{const w=navigator.serviceWorker;if(!w)return true;const mine=new URL('sw.js',location.href).href,ok=()=>w.controller?.scriptURL==mine;try{await w.register('sw.js',{updateViaCache:'none'});for(let i=0;i<50&&!ok();i++)await new Promise(r=>setTimeout(r,100))}catch{}return ok()||!w.controller};
let solo=false;
async function boot(){if(!solo&&!(solo=await alone())){document.body.classList.add('out');$('app').innerHTML='<main class="lgn"><div class="card"><h1>צריך לרענן את העמוד</h1><p>אם זה חוזר, סוגרים את כל הלשוניות של האתר ופותחים שוב.</p></div></main>';return}if(!L.sb){$('app').innerHTML='<main class="lgn"><div class="card"><h1>האתר עוד לא מחובר למסד הנתונים</h1></div></main>';document.body.classList.add('out');return}
const{data:{session}}=await L.sb.auth.getSession();if(!session)return login();S.uid=session.user.id;if(over()){const kn=known();if(kn){localStorage.removeItem('m360-d-'+S.uid);localStorage.removeItem('m360-s-'+S.uid)}await L.sb.auth.signOut({scope:'local'});localStorage.removeItem('m360-t');return login(kn?'עברו 30 יום. צריך להיכנס שוב.':'עברו 5 שעות בלי פעילות. צריך להיכנס שוב.')}document.body.classList.add('out');$('app').innerHTML='<main class="lgn"><div class="card"><h1>טוען...</h1></div></main>';
try{setPR(await L.profiles());const me=PR.find(p=>p.id==session.user.id);if(!me||!me.active){await L.sb.auth.signOut({scope:'local'});return login('המשתמשת עוד לא אושרה. צריך לבקש מהאדמין לאשר אותה במסך משתמשות.')}S.user=me.code;S.rep=adm()?'all':'mine';try{const p=JSON.parse(localStorage.getItem('m360-'+me.code)||'{}');for(const k of['hide','slices','pins'])if(p[k])S[k]=p[k]}catch{}if(!await second())return;setPR(await L.profiles());await L.start({S:()=>S,render,toast,rep:()=>!adm()});idle();setInterval(async()=>{try{setPR(await L.profiles())}catch{}},60000);document.body.classList.remove('out');render()}catch(e){console.error(e);$('app').innerHTML='<main class="lgn"><div class="card"><h1>לא הצלחתי לטעון את הנתונים</h1><p>כדאי לבדוק את החיבור לאינטרנט ולרענן.</p></div></main>'}}
boot();""")
r("L.flush();","L.flush();if(S.user)localStorage.setItem('m360-'+S.user,JSON.stringify({hide:S.hide,slices:S.slices,pins:S.pins}));")if 0 else None
r("rdr=0}L.flush();","rdr=0}L.flush();if(S.user)localStorage.setItem('m360-'+S.user,JSON.stringify({hide:S.hide,slices:S.slices,pins:S.pins}));")
r(".mgr{margin-bottom",".out header>:not(.logo){display:none}.lgn{display:grid;place-items:center;grid-column:1/-1;width:100%}.lgn .card{width:min(420px,100%);padding:28px}.lgn label{display:block;margin-top:14px}.lgn input{width:100%;margin-top:4px}.lgn button{width:100%;margin-top:6px}.lgn ol{padding-inline-start:22px;margin:10px 0}#qr{display:block;width:190px;height:190px;margin:10px auto;background:#fff}#sync{font-size:14px;color:#13633f}#sync.busy{color:#5b6780}#sync.bad{color:#fff;background:#b3261e;padding:4px 12px;border-radius:14px;font-weight:700}#me{font-weight:600}.mgr{margin-bottom")
# --- פיצול לקבצים
i=s.rindex("<script>");j=s.rindex("</script>");js=s[i+8:j].strip();assert js[0]=='{' and js[-1]=='}'
js=js[:-1]+r'''
// גרסה חדשה באתר: פס קטן למעלה עם כפתור רענון, בלי לאבד מה שפתוח
const VR=/app\.js\?v=(\w+)/,mv=VR.exec(document.querySelector('script[src^="app.js"]')?.src||'')?.[1],vck=async()=>{if(!mv||$('nver'))return;try{const v=VR.exec(await(await fetch(location.pathname,{cache:'no-store'})).text())?.[1];if(!v||v==mv)return;const d=document.createElement('div');d.id='nver';d.setAttribute('role','status');d.innerHTML='<b>יש עדכון חדש למערכת.</b> אם פתוחה התקשרות, קודם שומרים. <button class="pri">רענון</button>';d.querySelector('button').onclick=()=>location.reload();document.body.prepend(d)}catch{}};
setTimeout(vck,3000);setInterval(vck,120000);
'''+'}'
s=s.replace('</style>','#nver{background:#fff4cf;border-bottom:1px solid #f0dc9a;padding:8px 24px;display:flex;gap:10px;align-items:center;justify-content:center;font-size:15px}#nver button{min-height:32px;padding:2px 16px}</style>',1)
i=s.rindex("<script>");j=s.rindex("</script>")
open(H+'/src/app.gen.js','w',encoding='utf8').write("import * as L from './live.js';\n"+js[1:-1])
csp="default-src 'none'; script-src 'self'; style-src 'unsafe-inline' 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com 'self' data:; img-src 'self' data: blob:; connect-src 'self' https://liuzgsebquzpqcypdzxp.supabase.co"+os.environ.get('CSPX','')+"; form-action 'none'; base-uri 'none'"
h=s[:i]+'<script src="config.js"></script><script type="module" src="app.js"></script>'+s[j+9:]
h=re.sub(r"<title>[^<]*</title>","<title>מטוב 360</title>",h)
m=re.search(r"<meta charset[^>]*>",h,re.I);h=h[:m.end()]+f'<meta http-equiv="Content-Security-Policy" content="{csp}"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">'+h[m.end():]
os.makedirs(OUT,exist_ok=True);open(OUT+'/sw.js','w',encoding='utf8').write("// לא שומר שום דבר. קיים רק כדי שאתר אחר באותה כתובת לא יטפל בעמוד הזה.\nself.addEventListener('install',()=>self.skipWaiting());\nself.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));\n");open(OUT+'/index.html','w',encoding='utf8').write(h)
subprocess.run([NM+'/.bin/esbuild',H+'/src/app.gen.js','--bundle','--format=esm','--target=es2022','--minify','--legal-comments=none','--charset=utf8','--outfile='+OUT+'/app.js'],check=True,env={**os.environ,'NODE_PATH':NM})
for w in['050-555','example.com','דנה לוי','טריפל סי','חברות_לדוגמה','הדמיה, נתונים']:
    for f in['app.js','index.html']:
        if w in open(OUT+'/'+f,encoding='utf8').read():print('שאריות הדמיה:',w,f)
import hashlib
v=hashlib.sha256(b''.join(open(OUT+'/'+f,'rb').read() for f in['app.js','config.js'] if os.path.exists(OUT+'/'+f))+h.encode()).hexdigest()[:10]
h=h.replace('src="config.js"',f'src="config.js?v={v}"').replace('src="app.js"',f'src="app.js?v={v}"');assert h.count('?v='+v)==2
open(OUT+'/index.html','w',encoding='utf8').write(h)
