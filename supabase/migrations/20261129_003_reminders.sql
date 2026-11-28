-- תזכורות לחוגים ולאירועים בהתראות Push, גם כשהאפליקציה סגורה.
-- כל טלפון שמפעיל תזכורות נשמר כאן עם ההעדפות שלו (על מי, וכמה דקות לפני).
-- pg_cron קורא כל דקה לפונקציית Edge בשם send-reminders, והיא שולחת את מה שהגיע זמנו.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references app_private.households (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  -- ריק = כולם. אירועים של כל המשפחה (person = null) תמיד נשלחים.
  people text[] not null default '{}' check (people <@ array['shir', 'michal', 'eitan', 'amit']),
  lead_minutes int not null default 15 check (lead_minutes between 0 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_household_idx on public.push_subscriptions (household_id);

create trigger touch_updated_at before update on public.push_subscriptions
  for each row execute function app_private.touch_updated_at();

-- בלי מדיניות לאנונימיים: לא קוראים ולא כותבים ישירות, רק דרך הפונקציות למטה.
alter table public.push_subscriptions enable row level security;

-- מה כבר נשלח, כדי לא לשלוח את אותה תזכורת פעמיים
create table app_private.reminders_sent (
  subscription_id uuid not null references public.push_subscriptions (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  occurs_on date not null,
  sent_at timestamptz not null default now(),
  primary key (subscription_id, event_id, occurs_on)
);

-- מפתח VAPID הציבורי (נוצר בהרצה הראשונה של send-reminders; הפרטי נשמר ב־Vault)
create table app_private.settings (
  key text primary key,
  value text not null
);

-- ---------- פונקציות לאפליקציה ----------

create or replace function public.push_public_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select value from app_private.settings where key = 'vapid_public_key'
$$;

grant execute on function public.push_public_key() to anon, authenticated;

-- שמירה או עדכון של טלפון, לפי קוד המשפחה בכותרת
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_people text[],
  p_lead_minutes int
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid := app_private.household_id();
begin
  if hid is null then
    raise exception 'invalid family code' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (household_id, endpoint, p256dh, auth, people, lead_minutes)
  values (hid, p_endpoint, p_p256dh, p_auth, coalesce(p_people, '{}'), p_lead_minutes)
  on conflict (endpoint) do update
    set household_id = excluded.household_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        people = excluded.people,
        lead_minutes = excluded.lead_minutes;
end;
$$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint
$$;

grant execute on function public.save_push_subscription(text, text, text, text[], int) to anon, authenticated;
grant execute on function public.delete_push_subscription(text) to anon, authenticated;

-- ---------- התזכורות שהגיע זמנן ----------

-- מחזיר את מה שצריך לשלוח עכשיו ומסמן אותו כנשלח (באותה פעולה, כדי שלא יישלח פעמיים).
-- חוג שבועי: כל 7 ימים מהתאריך הראשון, עד repeat_until, בלי skip_dates.
-- אירוע בלי שעה לא מקבל תזכורת. תזכורת שפוספסה ביותר מ־5 דקות לא נשלחת באיחור.
create or replace function app_private.claim_due_reminders()
returns table (
  subscription_id uuid,
  endpoint text,
  p256dh text,
  auth text,
  event_id uuid,
  title text,
  person text,
  start_time time,
  occurs_on date,
  lead_minutes int
)
language sql
volatile
security definer
set search_path = ''
as $$
  delete from app_private.reminders_sent where sent_at < now() - interval '3 days';

  with today as (
    select (now() at time zone 'Asia/Jerusalem')::date as d
  ),
  occurrences as (
    select e.id, e.household_id, e.title, e.person, e.start_time, day::date as occurs_on,
      ((day::date + e.start_time) at time zone 'Asia/Jerusalem') as starts_at
    from public.events e
    cross join today
    cross join generate_series(today.d, today.d + 1, interval '1 day') as day
    where e.start_time is not null
      and day::date >= e.date
      and case
        when e.repeat = 'weekly' then (day::date - e.date) % 7 = 0
          and (e.repeat_until is null or day::date <= e.repeat_until)
        else day::date = e.date
      end
      and not (day::date = any (e.skip_dates))
  ),
  due as (
    select s.id as subscription_id, s.endpoint, s.p256dh, s.auth,
      o.id as event_id, o.title, o.person, o.start_time, o.occurs_on, s.lead_minutes
    from occurrences o
    join public.push_subscriptions s on s.household_id = o.household_id
    where (cardinality(s.people) = 0 or o.person is null or o.person = any (s.people))
      and o.starts_at - make_interval(mins => s.lead_minutes) <= now()
      and o.starts_at - make_interval(mins => s.lead_minutes) > now() - interval '5 minutes'
  ),
  claimed as (
    insert into app_private.reminders_sent (subscription_id, event_id, occurs_on)
    select subscription_id, event_id, occurs_on from due
    on conflict do nothing
    returning subscription_id, event_id, occurs_on
  )
  select d.*
  from due d
  join claimed c using (subscription_id, event_id, occurs_on);
$$;

revoke all on function app_private.claim_due_reminders() from public, anon, authenticated;

-- ---------- הפעלה כל דקה ----------

-- סוד משותף בין pg_cron לפונקציה, כדי שרק pg_cron יפעיל אותה
select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'reminders_cron_secret');

select cron.schedule(
  'send-reminders',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://jooyitcfpwuazgwzrrnn.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  );
  $$
);
