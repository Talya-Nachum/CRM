-- מפתח סימלס נשמר מוצפן בכספת של Supabase. אדמין יכולה להחליף, אף משתמשת לא יכולה לקרוא. רק השרת קורא
create or replace function public.set_seamless_key(k text) returns void language plpgsql security definer set search_path='' as $$
declare i uuid;
begin
  if (select public.is_admin()) is not true then raise exception 'not allowed' using errcode='42501'; end if;
  if length(k)<8 or length(k)>4000 then raise exception 'bad key'; end if;
  select id into i from vault.secrets where name='seamless_api_key';
  if i is null then perform vault.create_secret(k,'seamless_api_key'); else perform vault.update_secret(i,k); end if;
end $$;
create or replace function public.seamless_key() returns text language sql stable security definer set search_path='' as
$$ select decrypted_secret from vault.decrypted_secrets where name='seamless_api_key' $$;
revoke execute on function public.set_seamless_key(text),public.seamless_key() from public,anon,authenticated;
grant execute on function public.set_seamless_key(text) to authenticated;
grant execute on function public.seamless_key() to service_role;
