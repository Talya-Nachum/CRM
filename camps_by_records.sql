-- נציגה רואה קמפיין אם סומנה בו, או אם יש לה בו רשומות. אין צורך לסמן נציגות בקמפיין
create or replace function public.my_camps() returns setof bigint language sql stable security definer set search_path='' as
$$ select c.id from public.campaigns c where not c.deleted and (c.data->'reps' ? (select public.my_code())
   or c.id in (select (a.data->>'camp')::bigint from public.activities a where not a.deleted and a.rep=(select public.my_code()))) $$;
drop policy cp_r on public.campaigns;
create policy cp_r on public.campaigns for select to authenticated using ((select public.sees_all()) or ((select public.is_active()) and id in (select public.my_camps())));
-- נציגה לא יכולה לפתוח לעצמה קמפיין זר על ידי רשומה שהיא יוצרת או מעבירה
drop policy ac_i on public.activities;
create policy ac_i on public.activities for insert to authenticated with check ((select public.is_admin()) or (data->>'rep'=(select public.my_code()) and (data->>'camp')::bigint in (select public.my_camps())));
drop policy ac_u on public.activities;
create policy ac_u on public.activities for update to authenticated
  using ((select public.is_admin()) or rep=(select public.my_code())) with check ((select public.is_admin()) or (data->>'rep'=(select public.my_code()) and (data->>'camp')::bigint in (select public.my_camps())));
