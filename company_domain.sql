-- דומיין ייחודי לכל חברה. אם הדומיין כבר תפוס, נשאר הערך הקודם
create index companies_dom on public.companies((data->>'dom'));
create or replace function public.company_dom() returns trigger language plpgsql security definer set search_path='' as $$
declare d text:=lower(btrim(coalesce(new.data->>'dom',''))); o text:='';
begin
  if tg_op='UPDATE' then o:=coalesce(old.data->>'dom',''); end if;
  if d<>'' and d<>o then
    perform pg_advisory_xact_lock(360002);
    if exists(select 1 from public.companies x where x.data->>'dom'=d and not x.deleted and x.id<>new.id) then d:=o; end if;
  end if;
  if new.data ? 'dom' then new.data=jsonb_set(new.data,'{dom}',to_jsonb(d)); end if;
  return new;
end $$;
revoke execute on function public.company_dom() from public,anon,authenticated;
create trigger dom before insert or update on public.companies for each row execute function public.company_dom();
