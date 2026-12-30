// שרת בדיקה מקומי שמחקה את Supabase מעל Postgres אמיתי, כדי לבדוק הרשאות בלי נתונים אמיתיים
const http = require('http'), fs = require('fs'), { Pool, types } = require('pg');
types.setTypeParser(20, Number);
const pool = new Pool({ host: '127.0.0.1', port: 5544, user: 'postgres', database: process.env.DB, max: 10 });
const SITE = process.env.SITE, PORT = +process.env.PORT || 5599;
let down = false;
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x');
  let b = '';
  for await (const c of q) b += c;
  const J = (c, o) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(o === undefined ? '' : JSON.stringify(o)); };
  if (u.pathname === '/_down') { down = u.search === '?1'; return J(200, down); }
  if (u.pathname === '/_sql') { try { return J(200, (await pool.query(b)).rows); } catch (e) { return J(500, e.message); } }
  if (down && /^\/(auth|rest)\//.test(u.pathname)) return s.destroy();
  if (u.pathname === '/auth/v1/token') {
    const d = JSON.parse(b);
    const r = (await pool.query('select id,email from auth.users where email=$1 and pw=$2', [d.email, d.password])).rows[0];
    if (!r) return J(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    const e = Math.floor(Date.now() / 1000) + 3600;
    const t = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: r.id, exp: e, role: 'authenticated' }) + '.c2ln';
    return J(200, { access_token: t, token_type: 'bearer', expires_in: 3600, expires_at: e, refresh_token: 'r', user: { id: r.id, email: r.email, aud: 'authenticated', app_metadata: {}, user_metadata: {} } });
  }
  if (u.pathname === '/auth/v1/logout') return J(204);
  if (u.pathname.startsWith('/rest/v1/')) {
    const t = u.pathname.slice(9), P = [], W = [];
    if (!/^[a-z]+$/.test(t)) return J(404, {});
    let uid = '', role = 'anon';
    try { uid = JSON.parse(Buffer.from(q.headers.authorization.split(' ')[1].split('.')[1], 'base64url')).sub; role = 'authenticated'; } catch { }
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
      await c.query('set local role ' + role);
      await c.query("select set_config('request.uid',$1,true)", [uid]);
      let r;
      if (q.method === 'GET') r = await c.query(`select ${sel} from public.${t}${w}${ord ? ' order by ' + ord.split('.')[0] : ''}${lim ? ' limit ' + (+lim) : ''}`, P);
      else {
        const d = JSON.parse(b), A = Array.isArray(d) ? d : [d], K = Object.keys(A[0]);
        const v = (a, k) => { P.push(k === 'data' ? JSON.stringify(a[k]) : a[k]); return '$' + P.length; };
        if (q.method === 'POST') r = await c.query(`insert into public.${t}(${K}) values ${A.map(a => '(' + K.map(k => v(a, k)).join(',') + ')')} returning ${sel}`, P);
        else r = await c.query(`update public.${t} set ${K.map(k => k + '=' + v(d, k))}${w} returning ${sel}`, P);
      }
      await c.query('commit');
      return J(q.method === 'POST' ? 201 : 200, r.rows);
    } catch (e) {
      await c.query('rollback');
      return J(e.code === '42501' ? 403 : e.code === '23505' ? 409 : 400, { code: e.code, message: e.message });
    } finally { c.release(); }
  }
  const f = u.pathname === '/' ? '/index.html' : u.pathname;
  if (f === '/config.js') { s.writeHead(200, { 'content-type': 'text/javascript' }); return s.end("window.M360={url:location.origin,key:'k'}"); }
  try { const d = fs.readFileSync(SITE + f); s.writeHead(200, { 'content-type': f.endsWith('js') ? 'text/javascript' : 'text/html; charset=utf-8' }); s.end(d); } catch { J(404, {}); }
}).listen(PORT, () => console.log('up'));
