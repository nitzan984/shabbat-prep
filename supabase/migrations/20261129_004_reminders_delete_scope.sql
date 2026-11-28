-- ביטול תזכורות רק בתוך המשפחה: מוחקים הרשמה של טלפון רק עם קוד המשפחה שאליה היא שייכת.
create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions
  where endpoint = p_endpoint
    and household_id = (select app_private.household_id())
$$;
