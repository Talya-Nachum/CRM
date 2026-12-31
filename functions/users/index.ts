// הוספת משתמשת וסיסמה חדשה, רק על ידי אדמין שנכנסה עם קוד מהטלפון
const ORIGIN = Deno.env.get('SITE_ORIGIN') || 'https://talya-nachum.github.io', URL_ = Deno.env.get('SUPABASE_URL');
const H = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const svc = () => { const o = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); if (o) return o; try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; } };
const adm = (p: string, method = 'GET', body?: unknown) => { const k = svc(); return fetch(URL_ + p, { method, headers: { apikey: k, ...(k.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + k }), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); };
const pass = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint32Array(12)), s = [...r].map(x => A[x % A.length]).join(''); return 'M' + s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8); };
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  if (req.method !== 'POST') return out({ err: 'method' }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.a === 'ping') return out({ ready: (await adm('/auth/v1/admin/users?page=1&per_page=1')).ok });
    const h = { Authorization: req.headers.get('Authorization') || '', apikey: req.headers.get('apikey') || '', 'Content-Type': 'application/json', Prefer: 'return=representation' };
    const me = await fetch(URL_ + '/rest/v1/rpc/is_admin', { method: 'POST', headers: h, body: '{}' });
    if (!me.ok || (await me.json()) !== true) return out({ err: 'auth' }, 403);
    if (b.a === 'add') {
      const email = String(b.email || '').trim().toLowerCase(), name = String(b.name || '').replace(/[<>&"]/g, '').trim().slice(0, 60), role = b.role === 'admin' ? 'admin' : 'rep';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return out({ err: 'email' });
      if (!name) return out({ err: 'name' });
      await adm('/rest/v1/invites?email=eq.' + encodeURIComponent(email), 'DELETE');
      const i = await adm('/rest/v1/invites', 'POST', { email });
      if (!i.ok) { console.error('invite', i.status); return out({ err: 'server' }); }
      const pw = pass(), u = await adm('/auth/v1/admin/users', 'POST', { email, password: pw, email_confirm: true });
      const d = await u.json();
      if (!u.ok) { await adm('/rest/v1/invites?email=eq.' + encodeURIComponent(email), 'DELETE'); console.error('add', u.status, d.error_code || d.code); return out({ err: /exists/.test(d.error_code || '') ? 'exists' : 'server' }); }
      const p = await fetch(URL_ + '/rest/v1/profiles?id=eq.' + d.id, { method: 'PATCH', headers: h, body: JSON.stringify({ name, role, active: true }) });
      return out({ email, pw, ok: p.ok });
    }
    if (b.a === 'pass') {   // רק לנציגות, לא לאדמין אחרת
      const q = await fetch(URL_ + '/rest/v1/profiles?select=id,email,role&code=eq.' + encodeURIComponent(String(b.code || '')), { headers: h }), p = q.ok ? (await q.json())[0] : null;
      if (!p || p.role !== 'rep') return out({ err: 'auth' }, 403);
      const pw = pass(), u = await adm('/auth/v1/admin/users/' + p.id, 'PUT', { password: pw });
      if (u.ok) await adm('/rest/v1/trusted_devices?uid=eq.' + p.id, 'DELETE');   // סיסמה חדשה מבטלת גם את המחשבים המוכרים
      return out(u.ok ? { email: p.email, pw, ok: true } : { err: 'server' });
    }
    return out({ err: 'action' }, 400);
  } catch (e) { console.error(e); return out({ err: 'server' }); }
});
