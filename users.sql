-- משתמשת חדשה נוצרת רק מתוך האתר, על ידי אדמין. הרשמה עצמאית נחסמת במסד
create table public.invites(email text primary key,at timestamptz not null default now());
alter table public.invites enable row level security;
revoke all on public.invites from anon,authenticated;
grant select,insert,delete on public.invites to service_role;
create or replace function public.new_user() returns trigger language plpgsql security definer set search_path='' as $$
declare first boolean;
begin
  lock table public.profiles in share row exclusive mode;
  select not exists(select 1 from public.profiles) into first;
  if not first and not exists(select 1 from public.invites where email=lower(new.email) and at>now()-interval '10 minutes') then
    raise exception 'signup closed';
  end if;
  delete from public.invites where email=lower(new.email);
  insert into public.profiles(id,code,name,email,role,active)
  values(new.id,'u'||nextval('public.user_code_seq'),split_part(coalesce(new.email,''),'@',1),coalesce(new.email,''),
         case when first then 'admin' else 'rep' end,first);
  return new;
end $$;
revoke execute on function public.new_user() from public,anon,authenticated;
