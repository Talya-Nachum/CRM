-- מי שתויגה בהודעה בצ'אט רואה את ההודעה הזאת, גם אם היא נשלחה לנציגה אחרת
alter policy ms_r on public.messages using ((select public.is_admin()) or ((select public.is_active()) and (data->>'to' in ('all',(select public.my_code())) or data->'tg' ? (select public.my_code()))));
