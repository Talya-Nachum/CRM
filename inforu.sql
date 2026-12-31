-- וואטסאפ דרך אינפוריו: המפתח בכספת, תבניות שאדמין אישרה, ותיעוד הודעות שרק השרת כותב
create or replace function public.set_inforu(k text) returns void language plpgsql security definer set search_path='' as $$
declare i uuid;
begin
  if (select public.is_admin()) is not true then raise exception 'not allowed' using errcode='42501'; end if;
  if length(k)<8 or length(k)>4000 then raise exception 'bad key'; end if;
  select id into i from vault.secrets where name='inforu_api';
  if i is null then perform vault.create_secret(k,'inforu_api'); else perform vault.update_secret(i,k); end if;
end $$;
create or replace function public.inforu_key() returns text language sql stable security definer set search_path='' as
$$ select decrypted_secret from vault.decrypted_secrets where name='inforu_api' $$;

create table public.wa_tpl(
  id bigint primary key, name text not null check(length(name)<=300), body text not null check(length(body)<=4000),
  params jsonb not null default '[]', active boolean not null default true, upd timestamptz not null default now());
create table public.wa_msgs(
  id bigint generated always as identity (start with 360000001) primary key,
  con bigint not null, act bigint, camp bigint, phone text not null, o boolean not null, txt text not null,
  at timestamptz not null default clock_timestamp(), by text not null default '', tpl bigint, st int not null default 0,
  err text not null default '', ext text unique, upd timestamptz not null default clock_timestamp());
create index on public.wa_msgs(con);
create index on public.wa_msgs(phone,at);
create index on public.wa_msgs(upd);
create table public.wa_state(one boolean primary key default true check(one),last_try timestamptz,last_ok timestamptz);
insert into public.wa_state default values;

alter table public.wa_tpl enable row level security;
alter table public.wa_msgs enable row level security;
alter table public.wa_state enable row level security;
revoke all on public.wa_tpl,public.wa_msgs,public.wa_state from anon,authenticated;
grant select on public.wa_tpl,public.wa_msgs to authenticated;
create policy wt_r on public.wa_tpl for select to authenticated using ((select public.is_active()));
-- מי שרואה את איש הקשר רואה את ההודעות שלו
create policy wm_r on public.wa_msgs for select to authenticated using (con in (select c.id from public.contacts c));

create or replace function public.wa_phone(t text) returns text language sql immutable set search_path='' as
$$ select regexp_replace(regexp_replace(coalesce(t,''),'\D','','g'),'^(00)?9720?','0') $$;

create or replace function public.wa_tpl_save(i bigint,n text,b text,p jsonb,a boolean) returns void language plpgsql security definer set search_path='' as $$
begin
  if (select public.is_admin()) is not true then raise exception 'not allowed' using errcode='42501'; end if;
  if jsonb_typeof(p)<>'array' or jsonb_array_length(p)>20 then raise exception 'bad params'; end if;
  insert into public.wa_tpl(id,name,body,params,active) values(i,n,b,p,a)
  on conflict(id) do update set name=excluded.name,body=excluded.body,params=excluded.params,active=excluded.active,upd=now();
end $$;

-- כל הבדיקות לפני שליחה נעשות כאן, לא בדפדפן. מחזיר לכל התקשרות או שורה לשליחה או סיבה למה לא
create or replace function public.wa_prep(acts bigint[],t bigint,msg text) returns jsonb language plpgsql security definer set search_path='' as $$
declare me text:=(select public.my_code()); boss boolean:=(select public.is_admin()); r jsonb:='[]'; i bigint; a record; c record; p record; tp public.wa_tpl; ph text; why text; body text; vals jsonb; v text; k jsonb; nid bigint;
begin
  if (select public.is_active()) is not true then raise exception 'not allowed' using errcode='42501'; end if;
  if coalesce(array_length(acts,1),0) not between 1 and 100 then raise exception 'bad list'; end if;
  if array_length(acts,1)>1 and (boss is not true or t is null) then raise exception 'not allowed' using errcode='42501'; end if;
  if t is null then msg:=trim(coalesce(msg,'')); if length(msg) not between 1 and 2000 then raise exception 'bad text'; end if;
  else select * into tp from public.wa_tpl where id=t and active; if not found then raise exception 'bad tpl'; end if; end if;
  perform pg_advisory_xact_lock(360360);
  foreach i in array acts loop
    why:=null; vals:='[]'; nid:=null;
    select x.id,x.rep,x.data into a from public.activities x where x.id=i and not x.deleted;
    if not found or (boss is not true and a.rep is distinct from me) then r:=r||jsonb_build_object('act',i,'no','auth'); continue; end if;
    select x.id,x.data into c from public.contacts x where x.id=(a.data->>'con')::bigint and not x.deleted;
    if not found then r:=r||jsonb_build_object('act',i,'no','auth'); continue; end if;
    select x.id,x.data into p from public.campaigns x where x.id=(a.data->>'camp')::bigint;
    ph:=public.wa_phone(c.data->>'mob');
    if ph !~ '^05\d{8}$' then why:='mob';
    elsif exists(select 1 from public.activities x where not x.deleted and x.data->>'con'=c.id::text and x.data->>'type'=any(array['לא לפנות','חסום לשיחה','לקוח לא מאשר לשוחח','נסלק'])) then why:='stop';
    elsif not exists(select 1 from public.campaigns x where x.id::text=a.data->>'mail' and coalesce(nullif(x.data->>'appr',''),x.data->>'name')=coalesce(nullif(p.data->>'appr',''),p.data->>'name')) then why:='appr';
    elsif t is null and not exists(select 1 from public.wa_msgs m where m.phone=ph and not m.o and m.at>now()-interval '24 hours') then why:='win';
    elsif exists(select 1 from public.wa_msgs m where m.phone=ph and m.o and m.st not in(-1,-2) and case when t is null then m.tpl is null and m.txt=msg and m.at>now()-interval '1 minute' else m.tpl=t and m.at>now()-interval '24 hours' end) then why:='dup';
    end if;
    body:=msg;
    if why is null and t is not null then
      body:=tp.body;
      for k in select * from jsonb_array_elements(tp.params) loop
        v:=case k->>'k' when 'first' then split_part(trim(coalesce(c.data->>'name','')),' ',1) when 'full' then c.data->>'name'
          when 'comp' then (select x.data->>'name' from public.companies x where x.id=(a.data->>'co')::bigint)
          when 'camp' then p.data->>'name' when 'rep' then (select x.name from public.profiles x where x.code=me) else k->>'v' end;
        v:=trim(regexp_replace(coalesce(v,''),'\s+',' ','g'));
        if v='' or (k->>'k' in('first','full') and c.data->>'name'='ללא שם') then why:='val'; exit; end if;
        body:=replace(body,k->>'n',v); vals:=vals||jsonb_build_object('n',k->>'n','v',v);
      end loop;
    end if;
    if why is not null then r:=r||jsonb_build_object('act',i,'no',why); continue; end if;
    insert into public.wa_msgs(con,act,camp,phone,o,txt,by,tpl) values(c.id,i,p.id,ph,true,body,me,t) returning id into nid;
    r:=r||jsonb_build_object('act',i,'id',nid,'phone',ph,'txt',body,'vals',vals);
  end loop;
  return r;
end $$;

create or replace function public.wa_done(i bigint,s int,e text) returns void language sql security definer set search_path='' as
$$ update public.wa_msgs set st=s,err=left(coalesce(e,''),300),upd=clock_timestamp() where id=i and o and st=0 $$;

-- משיכת תשובות: פעם ב-5 דקות לכל המערכת יחד, ורק אם שלחנו משהו ב-60 הימים האחרונים
create or replace function public.wa_claim() returns timestamptz language plpgsql security definer set search_path='' as $$
declare f timestamptz; m timestamptz;
begin
  select min(at) into m from public.wa_msgs where o and at>now()-interval '60 days';
  if m is null then return null; end if;
  update public.wa_state set last_try=now() where last_try is null or last_try<now()-interval '4 minutes 50 seconds' returning coalesce(last_ok,m) into f;
  return greatest(f,now()-interval '7 days')-interval '10 minutes';
end $$;
-- נשמר רק מה ששייך למי ששלחנו לו מכאן, ורק אחרי ששלחנו. שאר ההודעות בחשבון לא נכנסות
create or replace function public.wa_in(j jsonb,upto timestamptz) returns int language plpgsql security definer set search_path='' as $$
declare m jsonb; ph text; w timestamptz; l record; n int:=0; q int;
begin
  for m in select * from jsonb_array_elements(j) loop
    ph:=public.wa_phone(m->>'phone'); w:=(m->>'at')::timestamptz;
    if (m->>'o')::boolean then
      update public.wa_msgs set st=(m->>'st')::int,upd=clock_timestamp() where id=(m->>'cid')::bigint and phone=ph and o and st<>(m->>'st')::int and st<>4 and (m->>'st')::int in(2,4,-2);
      get diagnostics q=row_count; n:=n+q;
      if (m->>'tpl')::boolean or exists(select 1 from public.wa_msgs where phone=ph and o and by<>'' and (id=(m->>'cid')::bigint or txt=m->>'txt' and at between w-interval '10 minutes' and w+interval '10 minutes')) then continue; end if;
    end if;
    select x.con,x.act,x.camp into l from public.wa_msgs x where x.phone=ph and x.o and x.by<>'' and x.st<>-1 and x.at<=w+interval '1 minute' order by x.at desc limit 1;
    if not found then continue; end if;
    insert into public.wa_msgs(con,act,camp,phone,o,txt,at,st,ext) values(l.con,l.act,l.camp,ph,(m->>'o')::boolean,left(m->>'txt',4000),w,2,ph||'|'||(m->>'at')||'|'||md5(m->>'txt')) on conflict(ext) do nothing;
    get diagnostics q=row_count; n:=n+q;
  end loop;
  if upto is not null then update public.wa_state set last_ok=upto; end if;
  return n;
end $$;

revoke execute on function public.set_inforu(text),public.inforu_key(),public.wa_phone(text),public.wa_tpl_save(bigint,text,text,jsonb,boolean),public.wa_prep(bigint[],bigint,text),public.wa_done(bigint,int,text),public.wa_claim(),public.wa_in(jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.set_inforu(text),public.wa_tpl_save(bigint,text,text,jsonb,boolean),public.wa_prep(bigint[],bigint,text) to authenticated;
grant execute on function public.inforu_key(),public.wa_done(bigint,int,text),public.wa_claim(),public.wa_in(jsonb,timestamptz) to service_role;
