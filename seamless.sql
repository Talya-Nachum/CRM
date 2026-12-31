-- יומן סימלס: מי חיפשה ומה נחשף. חשיפה שכבר שולמה נשלפת מכאן ולא מחויבת שוב. אדמין בלבד, בלי מחיקה ובלי עדכון
create table public.seamless_log(
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  who uuid not null default auth.uid(),
  kind text not null check (kind in ('search','request','reveal','none')),
  ref text not null default '', n int not null default 0, q text not null default '', data jsonb not null default '{}'
);
create index on public.seamless_log(ref) where ref<>'';
create index on public.seamless_log(at);
alter table public.seamless_log enable row level security;
revoke all on public.seamless_log from anon,authenticated;
grant select on public.seamless_log to authenticated;
grant insert(kind,ref,n,q,data) on public.seamless_log to authenticated;
create policy sl_r on public.seamless_log for select to authenticated using ((select public.is_admin()));
create policy sl_i on public.seamless_log for insert to authenticated with check ((select public.is_admin()) and who=(select auth.uid()));
