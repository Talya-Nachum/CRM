// חיבור לסימלס. המפתח נשמר כסוד בשרת. רק אדמין שנכנסה עם קוד מהטלפון יכולה להפעיל, וכל פעולה נרשמת
const API = 'https://api.seamless.ai/api/client/v1/', ORIGIN = Deno.env.get('SITE_ORIGIN') || 'https://talya-nachum.github.io';
const H = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const str = (v: unknown, n: number) => (typeof v === 'string' ? v : '').trim().slice(0, n);
class Bad extends Error {}
// המפתח יושב מוצפן בכספת. רק השרת יכול לקרוא אותו
const svc = () => { const o = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); if (o) return o; try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; } };
const getKey = async () => { const k = svc(), r = await fetch(Deno.env.get('SUPABASE_URL') + '/rest/v1/rpc/seamless_key', { method: 'POST', headers: { apikey: k, ...(k.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + k }), 'Content-Type': 'application/json' }, body: '{}' }); if (!r.ok) { console.error('key', r.status); throw new Bad('server'); } return String((await r.json()) || '').trim(); };
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  if (req.method !== 'POST') return out({ err: 'method' }, 405);
  const auth = req.headers.get('Authorization') || '', apikey = req.headers.get('apikey') || '';
  // כל פנייה למסד היא בהרשאות של המשתמשת עצמה, והמסד בודק את החתימה של הכניסה
  const db = (p: string, body?: unknown) => fetch(Deno.env.get('SUPABASE_URL') + '/rest/v1/' + p, { method: body ? 'POST' : 'GET', headers: { Authorization: auth, apikey, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const log = async (o: Record<string, unknown>) => { const r = await db('seamless_log', o); if (!r.ok) console.error('log', r.status); };
  try {
    const b = await req.json().catch(() => ({}));
    if (b.a === 'ping') return out({ ready: !!(await getKey()) });
    const me = await db('rpc/is_admin', {});
    if (!me.ok || (await me.json()) !== true) return out({ err: 'auth' }, 403);
    const set = b.a === 'setkey', key = set ? str(b.key, 4000) : await getKey();
    if (!key || /[^\x21-\x7e]/.test(key)) return out({ err: 'nokey' });
    const call = async (p: string, body?: unknown) => {
      const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { Token: key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
      if (!r.ok) { console.error('seamless', p.split('?')[0], r.status, (await r.text()).slice(0, 200)); throw new Bad(r.status === 401 || r.status === 403 ? 'badkey' : r.status === 402 ? 'credits' : r.status === 429 ? 'busy' : 'seamless'); }
      return r.json();
    };
    if (set) {
      await call('contacts/research/poll?requestIds=00000000-0000-0000-0000-000000000000');   // בדיקה בלי קרדיטים
      const w = await db('rpc/set_seamless_key', { k: key });
      return out(w.ok ? { ok: true } : { err: 'server' });
    }
    if (b.a === 'search') {
      const company = str(b.company, 120), name = str(b.name, 120), next = str(b.next, 4000);
      const roles = (Array.isArray(b.roles) ? b.roles : []).map((x: unknown) => str(x, 80)).filter(Boolean).slice(0, 8);
      if (!company) return out({ err: 'company' });
      const d = await call('search/contacts', { limit: 10, companyName: [company], ...(roles.length ? { jobTitle: roles } : {}), ...(name ? { fullName: [name] } : {}), ...(next ? { nextToken: next } : {}) });
      const x = d.supplementalData || {}, L = d.data || [];
      await log({ kind: 'search', n: L.length, q: [company, roles[0], name].filter(Boolean).join(' / ') });
      return out({ total: x.total ?? L.length, next: x.isMore ? x.nextToken || '' : '', list: L.map((c: any) => ({ id: String(c.searchResultId), n: c.fullName || c.name || '', r: c.jobTitle || c.title || '', c: c.companyName || c.company || '', dom: c.domain || '', city: c.companyCity || '', country: c.country || c.companyCountry || '', size: String(c.companySize || c.employeeSizeRange || ''), year: String(c.companyFoundedOn || '').slice(0, 4), li: /^https:\/\/([a-z]+\.)?linkedin\.com\//.test(c.liUrl || '') ? c.liUrl : '' })) });
    }
    if (b.a === 'reveal') {
      const id = str(b.id, 300);
      if (!id) return out({ err: 'id' });
      const q = await db('seamless_log?select=id,kind,data&ref=eq.' + encodeURIComponent(id));
      if (!q.ok) return out({ err: 'db' });   // בלי לדעת מה כבר שולם לא פונים לסימלס
      const old = await q.json(), had = (k: string) => old.filter((x: any) => x.kind === k).sort((x: any, y: any) => y.id - x.id)[0]?.data;
      if (had('reveal')) return out({ p: had('reveal'), again: true });
      if (had('none')) return out({ err: 'none' });
      let rq = had('request')?.rq;
      if (!rq) {
        const s = await call('contacts/research/single', { searchResultId: id });
        rq = s.requestId || s.data?.[0]?.requestId;
        if (!rq) throw new Bad('seamless');
        await log({ kind: 'request', ref: id, n: 1, q: str(b.name, 120), data: { rq: String(rq) } });
      }
      for (let i = 0; i < 20; i++) {
        await new Promise(r => setTimeout(r, +(Deno.env.get('POLL_MS') || 2000)));
        const e = (await call('contacts/research/poll?requestIds=' + encodeURIComponent(rq))).data?.[0];
        if (!e) continue;
        if (e.contact && (e.status === 'done' || e.status === 'duplicate')) {
          const k = e.contact, ph: { t: string; m: boolean }[] = [];
          for (let j = 1; j <= 10; j++) if (k['contactPhone' + j]) ph.push({ t: String(k['contactPhone' + j]), m: /mobile|cell/i.test(k['contactPhone' + j + 'DataType'] || '') });
          const p = { mail: String(k.email || ''), ph };
          await log({ kind: 'reveal', ref: id, q: str(b.name, 120), data: p });
          return out({ p });
        }
        if (['not found', 'missing', 'duplicate'].includes(e.status)) { await log({ kind: 'none', ref: id, q: str(b.name, 120) }); return out({ err: 'none' }); }
        if (e.status === 'error') throw new Bad('seamless');
      }
      return out({ err: 'slow' });
    }
    return out({ err: 'action' }, 400);
  } catch (e) {
    if (!(e instanceof Bad)) console.error(e);
    return out({ err: e instanceof Bad ? e.message : 'seamless' });
  }
});
