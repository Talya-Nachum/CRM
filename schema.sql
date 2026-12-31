-- מטוב 360: הקמת מסד הנתונים. מריצים פעם אחת ב-Supabase, במסך SQL Editor.
create table public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  name text not null default '',
  email text not null default '',
  role text not null default 'rep' check (role in ('admin','rep')),
  active boolean not null default false
);
create sequence public.user_code_seq;
create sequence public.act_code_seq start 300001;

create or replace function public.my_code() returns text language sql stable security definer set search_path='' as
$$ select code from public.profiles where id=(select auth.uid()) and active and (select auth.jwt()->>'aal')='aal2' $$;
create or replace function public.is_active() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.profiles where id=(select auth.uid()) and active and (select auth.jwt()->>'aal')='aal2') $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.profiles where id=(select auth.uid()) and active and role='admin' and (select auth.jwt()->>'aal')='aal2') $$;

-- המשתמשת הראשונה שנוצרת היא אדמין. כל השאר ממתינות לאישור שלה.
create or replace function public.new_user() returns trigger language plpgsql security definer set search_path='' as $$
declare first boolean;
begin
  lock table public.profiles in share row exclusive mode;
  select not exists(select 1 from public.profiles) into first;
  insert into public.profiles(id,code,name,email,role,active)
  values(new.id,'u'||nextval('public.user_code_seq'),split_part(coalesce(new.email,''),'@',1),coalesce(new.email,''),
         case when first then 'admin' else 'rep' end,first);
  return new;
end $$;
create trigger on_new_user after insert on auth.users for each row execute function public.new_user();

create table public.companies(id bigint primary key,data jsonb not null,rev int not null default 1,updated_at timestamptz not null default now(),updated_by uuid,created_by uuid,deleted boolean not null default false);
create table public.contacts(like public.companies including all);
create table public.campaigns(like public.companies including all);
create table public.activities(like public.companies including all);
create table public.messages(like public.companies including all);
alter table public.activities add column rep text generated always as (data->>'rep') stored;
create index on public.activities(rep);

-- מה נציגה רואה: רק את הקמפיינים שלה. כדי לפתוח לכולן את כל ההיסטוריה: update public.settings set open_history=true;
create table public.settings(one boolean primary key default true check (one),open_history boolean not null default false);
insert into public.settings default values;
create or replace function public.sees_all() returns boolean language sql stable security definer set search_path='' as
$$ select public.is_admin() or (public.is_active() and (select open_history from public.settings)) $$;
create or replace function public.my_camps() returns setof bigint language sql stable security definer set search_path='' as
$$ select id from public.campaigns where not deleted and data->'reps' ? (select public.my_code()) $$;
create or replace function public.my_acts() returns setof public.activities language sql stable security definer set search_path='' as
$$ select a.* from public.activities a where not a.deleted and (a.rep=(select public.my_code()) or (a.data->>'camp')::bigint in (select public.my_camps())) $$;
create or replace function public.my_cons() returns setof bigint language sql stable security definer set search_path='' as
$$ select (data->>'con')::bigint from public.my_acts() $$;
create or replace function public.my_cos() returns setof bigint language sql stable security definer set search_path='' as
$$ select (data->>'co')::bigint from public.my_acts() $$;

create table public.audit(
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  who uuid, tbl text not null, row_id bigint not null, old_data jsonb, new_data jsonb, deleted boolean not null
);
create index audit_row on public.audit(tbl,row_id);

create or replace function public.stamp_row() returns trigger language plpgsql security definer set search_path='' as $$
begin
  new.updated_at=clock_timestamp(); new.updated_by=auth.uid();
  if tg_op='INSERT' then
    new.rev=1; new.deleted=false; new.created_by=auth.uid();
    if tg_table_name='activities' then
      new.data=jsonb_set(new.data,'{code}',to_jsonb('EV'||nextval('public.act_code_seq')));
      if not public.is_admin() then new.data=new.data-'mn'; end if;
    end if;
  else
    new.id=old.id; new.rev=old.rev+1; new.created_by=old.created_by;
    if tg_table_name='activities' and not public.is_admin() then
      new.data=new.data-'mn'||case when old.data ? 'mn' then jsonb_build_object('mn',old.data->'mn') else '{}'::jsonb end;
      -- נציגה יכולה לבטל רק התקשרות שהיא עצמה יצרה ברגעים האחרונים (ביטול שכפול)
      if not (old.created_by=auth.uid() and old.rev<=2 and old.updated_at>clock_timestamp()-interval '2 minutes') then new.deleted=old.deleted; end if;
    end if;
  end if;
  return new;
end $$;
create or replace function public.audit_row() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.audit(who,tbl,row_id,old_data,new_data,deleted)
  values(auth.uid(),tg_table_name,new.id,case when tg_op='UPDATE' then old.data end,new.data,new.deleted);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['companies','contacts','campaigns','activities','messages'] loop
    execute format('create index on public.%I(updated_at)',t);
    execute format('create trigger stamp before insert or update on public.%I for each row execute function public.stamp_row()',t);
    execute format('create trigger audit after insert or update on public.%I for each row execute function public.audit_row()',t);
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon,authenticated',t);
    execute format('grant select,insert,update on public.%I to authenticated',t);
  end loop;
end $$;
alter table public.profiles enable row level security;
alter table public.audit enable row level security;
alter table public.settings enable row level security;
revoke all on public.profiles,public.audit,public.settings from anon,authenticated;
grant select on public.profiles,public.audit to authenticated;
grant update(name,role,active) on public.profiles to authenticated;
revoke execute on function public.new_user(),public.stamp_row(),public.audit_row() from public,anon,authenticated;
revoke execute on function public.my_code(),public.is_active(),public.is_admin(),public.sees_all(),public.my_camps(),public.my_acts(),public.my_cons(),public.my_cos() from public,anon;
revoke execute on function public.my_acts() from authenticated;
grant execute on function public.my_code(),public.is_active(),public.is_admin(),public.sees_all(),public.my_camps(),public.my_cons(),public.my_cos() to authenticated;

create policy p_read on public.profiles for select to authenticated using (id=(select auth.uid()) or (select public.is_active()));
create policy p_edit on public.profiles for update to authenticated
  using ((select public.is_admin()) and id<>(select auth.uid())) with check ((select public.is_admin()) and id<>(select auth.uid()));
create policy a_read on public.audit for select to authenticated using ((select public.is_admin()));

create policy co_r on public.companies for select to authenticated using ((select public.sees_all()) or ((select public.is_active()) and (created_by=(select auth.uid()) or id in (select public.my_cos()))));
create policy co_i on public.companies for insert to authenticated with check ((select public.is_active()));
create policy co_u on public.companies for update to authenticated using ((select public.sees_all()) or ((select public.is_active()) and (created_by=(select auth.uid()) or id in (select public.my_cos())))) with check ((select public.is_admin()) or not deleted);
create policy cn_r on public.contacts for select to authenticated using ((select public.sees_all()) or ((select public.is_active()) and (created_by=(select auth.uid()) or id in (select public.my_cons()))));
create policy cn_i on public.contacts for insert to authenticated with check ((select public.is_active()));
create policy cn_u on public.contacts for update to authenticated using ((select public.sees_all()) or ((select public.is_active()) and (created_by=(select auth.uid()) or id in (select public.my_cons())))) with check ((select public.is_admin()) or not deleted);
create policy cp_r on public.campaigns for select to authenticated using ((select public.sees_all()) or ((select public.is_active()) and data->'reps' ? (select public.my_code())));
create policy cp_i on public.campaigns for insert to authenticated with check ((select public.is_admin()));
create policy cp_u on public.campaigns for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy ac_r on public.activities for select to authenticated
  using ((select public.sees_all()) or ((select public.is_active()) and (rep=(select public.my_code()) or (data->>'camp')::bigint in (select public.my_camps()))));
create policy ac_i on public.activities for insert to authenticated with check ((select public.is_admin()) or data->>'rep'=(select public.my_code()));
create policy ac_u on public.activities for update to authenticated
  using ((select public.is_admin()) or rep=(select public.my_code())) with check ((select public.is_admin()) or data->>'rep'=(select public.my_code()));
create policy ms_r on public.messages for select to authenticated
  using ((select public.is_admin()) or ((select public.is_active()) and data->>'to' in ('all',(select public.my_code()))));
create policy ms_i on public.messages for insert to authenticated
  with check (data->>'by'=(select public.my_code()) and ((select public.is_admin()) or data->>'to'=(select public.my_code())));
create policy ms_u on public.messages for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
