\set QUIET 1
\pset tuples_only on
\pset format unaligned
select id as admin from profiles where code='u1' \gset
select id as rep from profiles where code='u2' \gset
select id as pend from profiles where code='u4' \gset
select set_config('request.jwt','{"aal":"aal2"}',false) \gset z_
\echo 1 anon must fail
set role anon; select count(*) from companies; reset role;
set role authenticated;
select set_config('request.uid',:'pend',false) \gset z_
\echo 2 pending sees 0 rows, cannot add, sees only self
insert into companies(id,data) values(1,'{}');
select count(*) from profiles;
select set_config('request.uid',:'admin',false) \gset z_
insert into companies(id,data) values(1,'{"name":"A"}'),(2,'{"name":"B"}');
insert into contacts(id,data) values(1,'{"name":"A"}'),(2,'{"name":"B"}');
insert into campaigns(id,data) values(1,'{"name":"C"}');
insert into activities(id,data) values(1,'{"rep":"u2","con":1,"co":1,"camp":1,"notes":"","mn":[{"t":"boss"}]}'),(2,'{"rep":"u3","con":2,"co":2,"camp":2,"notes":""}');
insert into messages(id,data) values(1,'{"to":"u3","by":"u1"}'),(2,'{"to":"all","by":"u1"}');
\echo 3 admin cannot demote self (0), can edit others (1)
with x as (update profiles set role='rep' where code='u1' returning 1) select count(*) from x;
with x as (update profiles set name='N' where code='u2' returning 1) select count(*) from x;
select set_config('request.uid',:'rep',false) \gset z_
\echo 4 rep: own 1, others 0, campaign 0, profile 0, delete-flag 0/err, messages 1
with x as (update activities set data=data||'{"notes":"hi","mn":[]}' where id=1 returning data) select data from x;
with x as (update activities set data=data||'{"notes":"hack"}' where id=2 returning 1) select count(*) from x;
with x as (update campaigns set data='{}' where id=1 returning 1) select count(*) from x;
with x as (update profiles set role='admin' where code='u2' returning 1) select count(*) from x;
update companies set deleted=true where id=1;
update activities set data=data||'{"rep":"u3"}' where id=1;
insert into campaigns(id,data) values(9,'{}');
insert into activities(id,data) values(9,'{"rep":"u3"}');
insert into messages(id,data) values(9,'{"to":"all","by":"u2"}');
delete from activities where id=1;
select count(*) from messages; select count(*) from audit;
select set_config('request.uid',:'admin',false) \gset z_
\echo 5 audit rows for admin
select tbl,row_id,(who=:'rep') from audit order by id desc limit 1;

select set_config('request.uid',:'rep',false) \gset z_
\echo 6 rep sees 1 company, 1 contact, 1 activity, 0 campaigns
select (select count(*) from companies),(select count(*) from contacts),(select count(*) from activities),(select count(*) from campaigns);
insert into contacts(id,data) values(5,'{"name":"new"}') returning id;
\echo 7 without phone code: 0 rows for rep and admin, no write
select set_config('request.jwt','{"aal":"aal1"}',false) \gset z_
select (select count(*) from companies),(select count(*) from activities),(select count(*) from profiles);
select set_config('request.uid',:'admin',false) \gset z_
select (select count(*) from companies),(select count(*) from activities),(select count(*) from audit);
insert into companies(id,data) values(7,'{}');
select * from public.my_acts();
reset role; set role authenticated; select set_config('request.jwt','{"aal":"aal2"}',false) \gset z_
select set_config('request.uid',:'admin',false) \gset z_
\echo 6 reminders: admin sees own 1, rep sees 0 and updates 0, forged owner stays own, anon fails
insert into reminders(id,data) values(1,'{"t":"private"}');
select count(*) from reminders;
select set_config('request.uid',:'rep',false) \gset z_
select count(*) from reminders;
with x as (update reminders set data='{}' where id=1 returning 1) select count(*) from x;
insert into reminders(id,data,created_by) values(2,'{"t":"r"}',:'admin');
select count(*),bool_and(created_by=:'rep') from reminders;
select set_config('request.jwt','{"aal":"aal1"}',false) \gset z_
select count(*) from reminders;
reset role; set role anon; select count(*) from reminders; reset role;
\echo 7 rep cannot delete old rows, can undo own fresh one
set role authenticated; select set_config('request.jwt','{"aal":"aal2"}',false) \gset z_
select set_config('request.uid',:'rep',false) \gset z_
insert into activities(id,data) values(77,'{"rep":"u2","con":1,"co":1,"camp":1}');
with x as (update activities set deleted=true where id in(1,77) returning id,deleted) select * from x order by 1;
reset role;
\echo 8 seamless key: rep cannot set, admin can set, nobody signed in can read, server can
set role authenticated; select set_config('request.uid',:'rep',false) \gset z_
select set_seamless_key('aaaaaaaaaa'); select seamless_key(); select * from vault.secrets;
select set_config('request.uid',:'admin',false) \gset z_
select set_seamless_key('aaaaaaaaaa'); select set_seamless_key('bbbbbbbbbb'); select seamless_key();
reset role; set role anon; select set_seamless_key('cccccccccc'); select seamless_key();
reset role; set role service_role; select seamless_key(); reset role;
