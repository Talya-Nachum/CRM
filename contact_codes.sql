-- קוד איש קשר: אמיתי מהמערכת הישנה (CN022376) או זמני (M000001). אותו קוד לא יכול להיות אצל שני אנשים
create sequence public.contact_code_seq;
revoke all on sequence public.contact_code_seq from public,anon,authenticated;
create index contacts_code on public.contacts((data->>'code'));
create or replace function public.contact_code() returns trigger language plpgsql security definer set search_path='' as $$
declare c text:=upper(btrim(coalesce(new.data->>'code',''))); o text:='';
begin
  if tg_op='UPDATE' then
    o:=coalesce(old.data->>'code','');
    if c='' or (not coalesce(public.is_admin(),false)) then c:=o; end if;
  elsif not coalesce(public.is_admin(),false) then c:='';
  end if;
  if c='' then
    -- מדלגים על קוד זמני שכבר הגיע בקובץ אקסל
    loop
      c:='M'||lpad(nextval('public.contact_code_seq')::text,6,'0');
      exit when not exists(select 1 from public.contacts x where x.data->>'code'=c and not x.deleted);
    end loop;
  end if;
  if c<>o then
    perform pg_advisory_xact_lock(360001);
    if exists(select 1 from public.contacts x where x.data->>'code'=c and not x.deleted and x.id<>new.id) then
      raise exception 'contact code % is taken',c;
    end if;
  end if;
  new.data=jsonb_set(new.data,'{code}',to_jsonb(c));
  return new;
end $$;
revoke execute on function public.contact_code() from public,anon,authenticated;
create trigger code before insert or update on public.contacts for each row execute function public.contact_code();
update public.contacts set data=data where not data ? 'code';
