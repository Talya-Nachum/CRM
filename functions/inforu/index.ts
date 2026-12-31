// וואטסאפ דרך אינפוריו. המפתח נקרא רק כאן, וכל הבדיקות של מי מותר לשלוח נעשות במסד
const API = 'https://capi.inforu.co.il/api/v2/WhatsApp/', ORIGIN = Deno.env.get('SITE_ORIGIN') || 'https://talya-nachum.github.io', URL_ = Deno.env.get('SUPABASE_URL');
const H = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const svc = () => { const o = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); if (o) return o; try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; } };
const adm = async (f: string, body: unknown = {}) => { const k = svc(), r = await fetch(URL_ + '/rest/v1/rpc/' + f, { method: 'POST', headers: { apikey: k, ...(k.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + k }), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), t = await r.text(); if (!r.ok) throw new Error(f + ' ' + r.status + ' ' + t.slice(0, 200)); return t ? JSON.parse(t) : null; };
type K = { u: string; t: string };
const key = async (): Promise<K | null> => { const s = await adm('inforu_key'); return s ? JSON.parse(s) : null; };
const call = async (k: K, f: string, Data: unknown) => {
  const b = new TextEncoder().encode(k.u + ':' + k.t), r = await fetch(API + f, { method: 'POST', headers: { Authorization: 'Basic ' + btoa(String.fromCharCode(...b)), 'Content-Type': 'application/json' }, body: JSON.stringify({ Data }), signal: AbortSignal.timeout(25000) });
  const d = await r.json().catch(() => null);
  return { http: r.status, ok: r.ok && d?.StatusId === 1, d, why: String([d?.StatusDescription, d?.DetailedDescription].filter(Boolean).join(' ') || r.status).slice(0, 300) };
};
// אינפוריו עובדים בשעון ישראל
const parts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(d).map(p => [p.type, p.value]));
const il = (d: Date) => { const p = parts(d); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`; };
const utc = (s: string) => { if (/(Z|[+-]\d\d:?\d\d)$/.test(s)) return new Date(s); const w = new Date(s + 'Z').getTime(), off = (t: number) => new Date(il(new Date(t)) + 'Z').getTime() - Math.floor(t / 1000) * 1000; return new Date(w - off(w - off(w))); };
const send = async (k: K, r: { id: number; phone: string; txt: string; vals: { n: string; v: string }[] }, tpl: number | null) => {
  let s = 1, e = '';
  try {
    const x = tpl
      ? await call(k, 'SendWhatsApp', { TemplateId: String(tpl), TemplateParameters: r.vals.map(p => ({ Name: p.n, Type: 'Text', Value: p.v })), Recipients: [{ Phone: r.phone }], Settings: { CustomerMessageID: String(r.id) } })
      : await call(k, 'SendWhatsAppChat', { Message: r.txt, Phone: r.phone, Settings: { CustomerMessageId: String(r.id) } });
    const D = x.d?.Data;
    if (!x.d || x.http >= 500) { s = 9; e = x.why; }
    else if (!x.ok) { s = -1; e = x.why; }
    else if (tpl && D && (D.Recipients === 0 || (Array.isArray(D.Errors) ? D.Errors.length : D.Errors))) { s = -1; e = typeof D.Errors === 'string' ? D.Errors : JSON.stringify(D.Errors || 'blocked'); }
  } catch (x) { s = 9; console.error('send', (x as Error).name); }   // אין תשובה: אולי נשלח. לא מנסים שוב לבד
  await adm('wa_done', { i: r.id, s, e });
  return { st: s, err: e };
};
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  if (req.method !== 'POST') return out({ err: 'method' }, 405);
  const h = { Authorization: req.headers.get('Authorization') || '', apikey: req.headers.get('apikey') || '', 'Content-Type': 'application/json' };
  const rpc = (f: string, body: unknown = {}) => fetch(URL_ + '/rest/v1/rpc/' + f, { method: 'POST', headers: h, body: JSON.stringify(body) });
  const is = async (f: string) => { const r = await rpc(f); return r.ok && (await r.json()) === true; };
  try {
    const b = await req.json().catch(() => ({}));
    if (!(await is('is_active'))) return out({ err: 'auth' }, 403);
    if (b.a === 'send') {
      const acts = (Array.isArray(b.acts) ? b.acts : []).map(Number).filter(Number.isSafeInteger), tpl = b.tpl ? Number(b.tpl) : null, k = await key();
      if (!k) return out({ err: 'nokey' });
      const p = await rpc('wa_prep', { acts, t: tpl, msg: b.txt ? String(b.txt) : null });
      if (!p.ok) { console.error('prep', p.status, (await p.text()).slice(0, 200)); return out({ err: p.status === 403 || p.status === 401 ? 'auth' : 'bad' }); }
      const L = await p.json(), todo = L.filter((x: { id?: number }) => x.id), res = L.filter((x: { no?: string }) => x.no);
      const one = async () => { for (let r; (r = todo.shift());) { const q = await send(k, r, tpl); res.push({ act: r.act, id: r.id, ...q }); } };
      await Promise.all(Array.from({ length: 5 }, one));
      return out({ res });
    }
    if (b.a === 'pull') {
      const k = await key(); if (!k) return out({ n: 0 });
      const f = await adm('wa_claim'); if (!f) return out({ n: 0 });
      const to = new Date(), q: Record<string, unknown> = { FromDateTime: il(new Date(f)), ToDateTime: il(to) }; let n = 0;
      for (let i = 0; i < 40; i++) {
        const x = await call(k, 'GetWhatsAppChats', q), none = /find active chat/i.test(x.why);
        if (!x.ok && !none) { console.error('pull', x.http, x.why); return out({ err: 'inforu', n }); }
        const M = (x.d?.Data?.Results || []).flatMap((c: { Messages?: unknown[] }) => c.Messages || []).map((m: Record<string, any>) => { const cid = String(m.CustomerMessageId || ''); return { phone: String(m.PhoneNumber || ''), at: utc(String(m.TimeSent)).toISOString(), txt: String(m.MessageText || '') || 'קובץ או תמונה (אפשר לראות באינפוריו)', o: m.Direction === 'Outgoing', st: Number(m.StatusId) || 0, cid: /^36\d{7}$/.test(cid) ? cid : null, tpl: !!(m.AddtionalInfo || m.AdditionalInfo)?.WhatsappTemplateInfo }; }).sort((a: { at: string }, c: { at: string }) => a.at < c.at ? -1 : 1);
        const L = x.d?.Data, more = !none && L?.LastChatId && L?.LastMessageDatetime;
        n += await adm('wa_in', { j: M, upto: more ? null : to.toISOString() });
        if (!more) break;
        q.LastChatId = L.LastChatId; q.LastMessageDatetime = L.LastMessageDatetime;
      }
      return out({ n });
    }
    if (!(await is('is_admin'))) return out({ err: 'auth' }, 403);
    if (b.a === 'ping') return out({ ready: !!(await key()) });
    if (b.a === 'setkey') {
      const k = { u: String(b.u || '').trim().slice(0, 200), t: String(b.t || '').trim().slice(0, 2000) };
      if (!k.u || k.t.length < 6) return out({ err: 'key' });
      const x = await call(k, 'GetTemplateList', {});
      if (!x.ok) { console.error('setkey', x.http, x.why); return out({ err: 'key' }); }
      const r = await rpc('set_inforu', { k: JSON.stringify(k) });
      return out(r.ok ? { ok: 1 } : { err: 'server' });
    }
    if (b.a === 'tpls') {
      const k = await key(); if (!k) return out({ err: 'nokey' });
      const x = await call(k, 'GetTemplateList', {}); if (!x.ok) { console.error('tpls', x.http, x.why); return out({ err: x.http === 401 ? 'key' : 'inforu' }); }
      return out({ list: (x.d.Data?.List || []).filter((t: { ApprovalStatus: number }) => t.ApprovalStatus === 1).map((t: Record<string, any>) => ({ id: t.TemplateId, name: String(t.TemplateName || ''), body: String(t.MessageText || ''), p: (t.TemplateParameters || []).map(String) })) });
    }
    return out({ err: 'action' }, 400);
  } catch (e) { console.error(e); return out({ err: 'server' }); }
});
