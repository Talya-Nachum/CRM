-- מחשב מוכר: אחרי קוד מהטלפון המחשב נזכר ל-30 יום, ובינתיים מספיקה סיסמה. ממחשב אחר עדיין צריך קוד
create table public.trusted_devices(id uuid primary key default gen_random_uuid(),uid uuid not null,hash text not null unique,until timestamptz not null default now()+interval '30 days',at timestamptz not null default now());
create table public.trusted_sessions(sid text primary key,uid uuid not null,dev uuid not null references public.trusted_devices(id) on delete cascade);
alter table public.trusted_devices enable row level security;
alter table public.trusted_sessions enable row level security;
revoke all on public.trusted_devices,public.trusted_sessions from anon,authenticated;
grant select,delete on public.trusted_devices to service_role;

create or replace function public.strong() returns boolean language sql stable security definer set search_path='' as
$$ select coalesce((select auth.jwt()->>'aal')='aal2',false) or exists(select 1 from public.trusted_sessions s join public.trusted_devices d on d.id=s.dev and d.uid=s.uid where s.sid=(select auth.jwt()->>'session_id') and s.uid=(select auth.uid()) and d.until>now()) $$;
create or replace function public.my_code() returns text language sql stable security definer set search_path='' as
$$ select code from public.profiles where id=(select auth.uid()) and active and (select public.strong()) $$;
create or replace function public.is_active() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.profiles where id=(select auth.uid()) and active and (select public.strong())) $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.profiles where id=(select auth.uid()) and active and role='admin' and (select public.strong())) $$;

-- רק מי שנכנסה עכשיו עם קוד מהטלפון יכולה לסמן מחשב כמוכר
create or replace function public.trust_add() returns text language plpgsql security definer set search_path='' as $$
declare t text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
  if (select auth.jwt()->>'aal') is distinct from 'aal2' or (select public.is_active()) is not true then raise exception 'not allowed' using errcode='42501'; end if;
  delete from public.trusted_devices where until<now();
  insert into public.trusted_devices(uid,hash) values(auth.uid(),encode(sha256(convert_to(t,'UTF8')),'hex'));
  return t;
end $$;
create or replace function public.trust_use(t text) returns boolean language plpgsql security definer set search_path='' as $$
declare d uuid; s text:=auth.jwt()->>'session_id';
begin
  if auth.uid() is null or coalesce(s,'')='' then return false; end if;
  select id into d from public.trusted_devices where uid=auth.uid() and hash=encode(sha256(convert_to(t,'UTF8')),'hex') and until>now();
  if d is null then return false; end if;
  insert into public.trusted_sessions(sid,uid,dev) values(s,auth.uid(),d) on conflict(sid) do update set dev=excluded.dev where trusted_sessions.uid=excluded.uid;
  return true;
end $$;
revoke execute on function public.strong(),public.trust_add(),public.trust_use(text) from public,anon,authenticated;
grant execute on function public.trust_add(),public.trust_use(text) to authenticated;
