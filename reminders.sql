-- תזכורות אישיות: כל אחת רואה ומעדכנת רק את שלה, גם אדמין לא רואה של אחרות
create table public.reminders(like public.companies including all);
create trigger stamp before insert or update on public.reminders for each row execute function public.stamp_row();
alter table public.reminders enable row level security;
revoke all on public.reminders from anon,authenticated;
grant select,insert,update on public.reminders to authenticated;
create policy rm_r on public.reminders for select to authenticated using ((select public.is_active()) and created_by=(select auth.uid()));
create policy rm_i on public.reminders for insert to authenticated with check ((select public.is_active()) and created_by=(select auth.uid()));
create policy rm_u on public.reminders for update to authenticated using ((select public.is_active()) and created_by=(select auth.uid())) with check ((select public.is_active()) and created_by=(select auth.uid()));
