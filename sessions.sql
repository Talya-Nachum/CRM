-- סיסמה חדשה מנתקת את המשתמשת מכל המחשבים
create or replace function public.kick(u uuid) returns void language sql security definer set search_path='' as
$$ delete from public.trusted_devices where uid=u; delete from auth.sessions where user_id=u $$;
revoke execute on function public.kick(uuid) from public,anon,authenticated;
grant execute on function public.kick(uuid) to service_role;
