// שרת בדיקה מקומי שמחקה את Supabase מעל Postgres אמיתי, כדי לבדוק הרשאות בלי נתונים אמיתיים
const http = require('http'), fs = require('fs'), { Pool, types } = require('pg');
types.setTypeParser(20, Number);
const pool = new Pool({ host: '127.0.0.1', port: 5544, user: 'postgres', database: process.env.DB, max: 10 });
const SITE = process.env.SITE, PORT = +process.env.PORT || 5599;
let down = false;
// הפונקציה האמיתית רצה כאן מול סימלס מדומה, בלי קרדיטים
const SEAM = { search: 0, single: 0, poll: 0, token: '' }, real = globalThis.fetch, js = o => new Response(JSON.stringify(o));
const FNS = {}; let cur = '';
globalThis.Deno = { env: { get: k => ({ SUPABASE_URL: 'http://127.0.0.1:' + PORT, SUPABASE_SERVICE_ROLE_KEY: 'svc', POLL_MS: '30' })[k] }, serve: f => { FNS[cur] = f; } };
globalThis.fetch = async (url, o) => {
  if (String(url).startsWith('https://capi.inforu.co.il/')) {
    const f = String(url).split('/').pop(), D = JSON.parse(o.body).Data, ok = d => js({ StatusId: 1, StatusDescription: 'Success', Data: d }), no = t => js({ StatusId: -2, StatusDescription: t, Data: null });
    INF.calls.push([f, D]); if (Buffer.from(o.headers.Authorization.slice(6), 'base64').toString() !== 'user1:token-abc') return new Response('{}', { status: 401 });
    if (f === 'GetTemplateList') return ok({ List: [{ TemplateId: 501, TemplateName: 'היכרות', MessageText: 'שלום [#1#], מדברים ממטוב לגבי [#2#].\r\nמתי נוח?', TemplateParameters: ['[#1#]', '[#2#]'], ApprovalStatus: 1 }, { TemplateId: 502, TemplateName: 'נדחתה', MessageText: 'x', TemplateParameters: [], ApprovalStatus: 3 }] });
    if (f === 'SendWhatsApp') { const p = D.Recipients[0].Phone; if (p.endsWith('99')) return ok({ Recipients: 0, Errors: 'blocked' }); if (p.endsWith('98')) throw new TypeError('net'); return ok({ Recipients: 1, Errors: null }); }
    if (f === 'SendWhatsAppChat') return ok(null);
    if (f === 'GetWhatsAppChats') { if (D.LastChatId) return ok({ Results: INF.page2, LastChatId: null }); return INF.chats.length ? ok({ Results: INF.chats, ...(INF.page2 ? { LastChatId: 7, LastMessageDatetime: 'x' } : {}) }) : no("Couldn't find active chat"); }
  }
  if (!String(url).startsWith('https://api.seamless.ai/')) return real(url, o);
  SEAM.token = o.headers.Token;
  if (SEAM.token !== 'testkey1') return new Response('{}', { status: 401 });
  if (/search\/contacts/.test(url)) { SEAM.search++; const d = JSON.parse(o.body), k = d.nextToken ? 10 : 0; SEAM.last = d; if (d.companyName[0] === 'Broke') return new Response('{}', { status: 402 }); return js({ success: true, supplementalData: { isMore: !k, total: 12, nextToken: k ? null : 'NX' }, data: Array.from({ length: k ? 2 : 10 }, (_, i) => ({ searchResultId: 'r' + (k + i), fullName: 'Test Person ' + (k + i), jobTitle: 'CIO', companyName: d.companyName[0], domain: 'test.local', companyCity: 'Haifa', country: 'Israel', companySize: '1,200', companyFoundedOn: '1990', liUrl: i ? 'https://www.linkedin.com/in/x' : 'javascript:alert(1)' })) }); }
  if (/research\/single/.test(url)) { SEAM.single++; return js({ requestId: 'q-' + JSON.parse(o.body).searchResultId }); }
  SEAM.poll++; const id = decodeURIComponent(String(url).split('requestIds=')[1]);
  if (id === 'q-r1') return js({ data: [{ status: 'not found' }] });
  return js({ data: [SEAM.poll % 2 ? { status: 'researching' } : { status: 'done', contact: { email: 'a@test.local', contactPhone1: '+97235550100', contactPhone1DataType: 'direct', contactPhone2: '+972505550123', contactPhone2DataType: 'mobile' } }] });
};
const INF = { calls: [], chats: [], page2: null };
const F = {};
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x');
  let b = '';
  for await (const c of q) b += c;
  const J = (c, o) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(o === undefined ? '' : JSON.stringify(o)); };
  if (u.pathname === '/_down') { down = u.search === '?1'; return J(200, down); }
  if (u.pathname === '/_sql') { try { return J(200, (await pool.query(b)).rows); } catch (e) { return J(500, e.message); } }
  if (down && /^\/(auth|rest)\//.test(u.pathname)) return s.destroy();
  const me = () => { try { return JSON.parse(Buffer.from(q.headers.authorization.split(' ')[1].split('.')[1], 'base64url')); } catch { return {}; } };
  if (u.pathname === '/auth/v1/token') {
    const d = JSON.parse(b);
    const r = (await pool.query('select id,email from auth.users where email=$1 and pw=$2', [d.email, d.password])).rows[0];
    if (!r) return J(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    return sess(r, 'aal1');
  }
  if (u.pathname === '/auth/v1/user') return J(200, { id: me().sub, email: 'x', aud: 'authenticated', app_metadata: {}, user_metadata: {}, factors: F[me().sub] || [] });
  if (u.pathname === '/auth/v1/factors') { const f = { id: 'f' + me().sub, factor_type: 'totp', status: 'unverified', friendly_name: 'm' }; F[me().sub] = [f]; return J(200, { id: f.id, type: 'totp', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h3v3H0zM6 0h3v3H6zM0 6h3v3H0z"/></svg>', secret: 'TEST', uri: '' } }); }
  if (/challenge$/.test(u.pathname)) return J(200, { id: 'c', type: 'totp', expires_at: 1 });
  if (/verify$/.test(u.pathname)) { if (JSON.parse(b).code !== '123456') return J(422, { code: 'mfa_verification_failed', message: 'Invalid TOTP code entered' }); F[me().sub][0].status = 'verified'; return sess({ id: me().sub, email: 'x' }, 'aal2'); }
  function sess(r, aal) {
    const sid = me().session_id || require('crypto').randomUUID();
    const e = Math.floor(Date.now() / 1000) + 3600;
    const t = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: r.id, exp: e, role: 'authenticated', aal, amr: [], session_id: sid }) + '.c2ln';
    return J(200, { access_token: t, token_type: 'bearer', expires_in: 3600, expires_at: e, refresh_token: 'r', user: { id: r.id, email: r.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, factors: F[r.id] || [] } });
  }
  if (u.pathname === '/auth/v1/logout') return J(204);
  if (u.pathname === '/_inf') { if (b) Object.assign(INF, JSON.parse(b)); return J(200, INF); }
  if (u.pathname === '/_seam') return J(200, SEAM);
  if (u.pathname.startsWith('/auth/v1/admin/users')) {
    if (q.headers.authorization !== 'Bearer svc') return J(401, {});
    if (q.method === 'GET') return J(200, { users: [] });
    const d = JSON.parse(b);
    if (q.method === 'PUT') { await pool.query('update auth.users set pw=$1 where id=$2', [d.password, u.pathname.split('/').pop()]); return J(200, {}); }
    if ((await pool.query('select 1 from auth.users where email=$1', [d.email])).rows.length) return J(422, { error_code: 'email_exists' });
    try { return J(200, { id: (await pool.query('insert into auth.users(email,pw) values($1,$2) returning id', [d.email, d.password])).rows[0].id }); } catch (e) { return J(500, { error_code: 'unexpected_failure', msg: e.message }); }
  }
  if (u.pathname.startsWith('/functions/v1/')) { const f = FNS[u.pathname.slice(14)]; const r = await f(new Request('http://x/', { method: q.method, headers: q.headers, ...(q.method === 'POST' ? { body: b } : {}) })); s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(await r.text()); }
  if (/rpc\/(set_)?seamless_key$/.test(u.pathname)) { const st = /set_/.test(u.pathname), c = await pool.connect(); try { await c.query('begin'); await c.query('set local role ' + (q.headers.authorization === 'Bearer svc' ? 'service_role' : 'authenticated')); await c.query("select set_config('request.uid',$1,true),set_config('request.jwt',$2,true)", [me().sub || '', JSON.stringify(me())]); const r = st ? await c.query('select public.set_seamless_key($1) x', [JSON.parse(b).k]) : await c.query('select public.seamless_key() x'); await c.query('commit'); return st ? J(204) : J(200, r.rows[0].x); } catch (e) { await c.query('rollback'); return J(403, { message: e.message }); } finally { c.release(); } }
  if (u.pathname.startsWith('/rest/v1/rpc/')) {
    const f = u.pathname.slice(13), A = JSON.parse(b || '{}'), K = Object.keys(A), c = await pool.connect();
    if (!/^[a-z_]+$/.test(f)) return J(404, {});
    try { await c.query('begin'); await c.query('set local role ' + (q.headers.authorization === 'Bearer svc' ? 'service_role' : 'authenticated')); await c.query("select set_config('request.uid',$1,true),set_config('request.jwt',$2,true)", [me().sub || '', JSON.stringify(me())]); const r = await c.query(`select to_jsonb(public.${f}(${K.map((k, i) => `${k}=>$${i + 1}`)})) x`, K.map(k => A[k] && typeof A[k] === 'object' && k !== 'acts' ? JSON.stringify(A[k]) : A[k])); await c.query('commit'); return J(200, r.rows[0].x); } catch (e) { await c.query('rollback'); return J(e.code === '42501' ? 403 : 400, { code: e.code, message: e.message }); } finally { c.release(); }
  }
  if (u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9), P = [], W = [];
    if (!/^[a-z_]+$/.test(t)) return J(404, {});
    let uid = '', role = 'anon', jwt = '';
    try { jwt = Buffer.from(q.headers.authorization.split(' ')[1].split('.')[1], 'base64url').toString(); uid = JSON.parse(jwt).sub; role = 'authenticated'; } catch { jwt = ''; }
    for (const [k, v] of u.searchParams) {
      if (['select', 'order', 'limit', 'columns'].includes(k)) continue;
      const i = v.indexOf('.'), o = v.slice(0, i), x = v.slice(i + 1);
      if (o === 'in') { P.push(x.slice(1, -1).split(',').map(Number)); W.push(`"${k}"=any($${P.length})`); }
      else { P.push(x); W.push(`"${k}"${o === 'gt' ? '>' : '='}$${P.length}`); }
    }
    const sel = u.searchParams.get('select') || '*', w = W.length ? ' where ' + W.join(' and ') : '';
    const ord = u.searchParams.get('order'), lim = u.searchParams.get('limit');
    const c = await pool.connect();
    try {
      await c.query('begin');
      await c.query('set local role ' + (q.headers.authorization === 'Bearer svc' ? 'service_role' : role));
      await c.query("select set_config('request.uid',$1,true)", [uid]);
      await c.query("select set_config('request.jwt',$1,true)", [jwt]);
      let r;
      if (q.method === 'GET') r = await c.query(`select ${sel} from public.${t}${w}${ord ? ' order by ' + ord.split('.')[0] : ''}${lim ? ' limit ' + (+lim) : ''}`, P);
      else {
        const d = JSON.parse(b || '{}'), A = Array.isArray(d) ? d : [d], K = Object.keys(A[0]);
        const v = (a, k) => { P.push(k === 'data' ? JSON.stringify(a[k]) : a[k]); return '$' + P.length; };
        if (q.method === 'POST') r = await c.query(`insert into public.${t}(${K}) values ${A.map(a => '(' + K.map(k => v(a, k)).join(',') + ')')} returning ${sel}`, P);
        else if (q.method === 'DELETE') r = await c.query(`delete from public.${t}${w}`, P);
        else r = await c.query(`update public.${t} set ${K.map(k => k + '=' + v(d, k))}${w} returning ${sel}`, P);
      }
      await c.query('commit');
      return J(q.method === 'POST' ? 201 : 200, r.rows);
    } catch (e) {
      await c.query('rollback');
      return J(e.code === '42501' ? 403 : e.code === '23505' ? 409 : 400, { code: e.code, message: e.message });
    } finally { c.release(); }
  }
  if (process.env.HOURS && /^\/CRM\/(?!matov360\/)/.test(u.pathname)) { const n = u.pathname.slice(5) || 'index.html'; try { const d = fs.readFileSync(process.env.HOURS + '/' + n); s.writeHead(200, { 'content-type': n.endsWith('js') ? 'text/javascript' : 'text/html; charset=utf-8' }); return s.end(d); } catch { return J(404, {}); } }
  const p0 = u.pathname.replace(/^\/CRM\/matov360/, '');
  const f = p0 === '/' ? '/index.html' : p0;
  if (f === '/config.js') { s.writeHead(200, { 'content-type': 'text/javascript' }); return s.end("window.M360={url:location.origin,key:'k'}"); }
  try { const d = fs.readFileSync(SITE + f); s.writeHead(200, { 'content-type': f.endsWith('js') ? 'text/javascript' : 'text/html; charset=utf-8' }); s.end(d); } catch { J(404, {}); }
}).listen(PORT, () => console.log('up'));
if (process.env.FNJS) (async () => { for (const n of ['seamless', 'users', 'inforu']) { cur = n; await import(process.env.FNJS + '/' + n + '.mjs'); } })();
