-- סנכרון דו־כיווני עם יומן גוגל (ראו supabase/functions/google-auth ו־google-sync).
-- לכל משפחה חיבור אחד: החשבון, היומן "הבית שלנו" שהאפליקציה יצרה, וה־syncToken של גוגל.
-- ה־refresh token נשמר ב־Vault בשם google_refresh_<household_id>, לא בטבלה.

create table app_private.google_links (
  household_id uuid primary key references app_private.households (id) on delete cascade,
  email text,
  calendar_id text,
  sync_token text,
  -- reconnect: גוגל ביטל את ההרשאה, צריך להתחבר מחדש
  status text not null default 'active' check (status in ('active', 'reconnect')),
  last_synced_at timestamptz,
  last_error text,
  -- כמה דברים בגוגל האפליקציה לא יודעת להציג (חזרה לא שבועית, מפגש בודד ששונה)
  skipped int not null default 0,
  created_at timestamptz not null default now()
);

-- קוד חד־פעמי לחיבור (OAuth state), תקף 10 דקות
create table app_private.google_auth_states (
  state text primary key,
  household_id uuid not null references app_private.households (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- לכל אירוע: המזהה שלו בגוגל, מתי סונכרן, וה־updated שגוגל החזיר לכתיבה שלנו (כדי לזהות "הד")
alter table public.events
  add column google_event_id text unique,
  add column google_synced_at timestamptz,
  add column google_updated text;

-- אירועים שנמחקו באפליקציה וצריך למחוק גם בגוגל
create table app_private.google_deleted (
  household_id uuid not null references app_private.households (id) on delete cascade,
  google_event_id text not null,
  deleted_at timestamptz not null default now(),
  primary key (household_id, google_event_id)
);

-- מחיקה באפליקציה נרשמת. מחיקה שבאה מגוגל (app.google_sync = on) לא חוזרת לגוגל.
create or replace function app_private.remember_google_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.google_event_id is not null and coalesce(current_setting('app.google_sync', true), '') <> 'on' then
    insert into app_private.google_deleted (household_id, google_event_id)
    values (old.household_id, old.google_event_id)
    on conflict do nothing;
  end if;
  return old;
end;
$$;

create trigger remember_google_delete after delete on public.events
  for each row execute function app_private.remember_google_delete();

-- סוד משותף בין המסד לפונקציה google-sync
select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'google_sync_secret');

-- ---------- פונקציות לאפליקציה, לפי קוד המשפחה ----------

create or replace function public.google_connect_start()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  hid uuid := app_private.household_id();
  s text;
begin
  if hid is null then
    raise exception 'invalid family code' using errcode = '42501';
  end if;
  delete from app_private.google_auth_states where household_id = hid or created_at < now() - interval '1 hour';
  s := encode(extensions.gen_random_bytes(24), 'hex');
  insert into app_private.google_auth_states (state, household_id) values (s, hid);
  return s;
end;
$$;

-- null כשלא מחובר (או קוד שגוי)
create or replace function public.google_status()
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'email', l.email,
    'status', l.status,
    'last_synced_at', l.last_synced_at,
    'last_error', l.last_error,
    'skipped', l.skipped
  )
  from app_private.google_links l
  where l.household_id = app_private.household_id()
$$;

create or replace function public.google_sync_now()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  hid uuid := app_private.household_id();
begin
  if hid is null then
    raise exception 'invalid family code' using errcode = '42501';
  end if;
  if not exists (select 1 from app_private.google_links where household_id = hid and status = 'active') then
    return;
  end if;
  perform net.http_post(
    url := 'https://jooyitcfpwuazgwzrrnn.supabase.co/functions/v1/google-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'google_sync_secret')
    ),
    body := jsonb_build_object('household_id', hid),
    timeout_milliseconds := 30000
  );
end;
$$;

-- ניתוק: מבטל את ההרשאה בגוגל, מוחק את הטוקן ואת הקישורים. היומן בגוגל ואירועיו נשארים.
create or replace function public.google_disconnect()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  hid uuid := app_private.household_id();
  token text;
begin
  if hid is null then
    raise exception 'invalid family code' using errcode = '42501';
  end if;
  select decrypted_secret into token from vault.decrypted_secrets where name = 'google_refresh_' || hid;
  if token is not null then
    perform net.http_post(
      url := 'https://oauth2.googleapis.com/revoke',
      params := jsonb_build_object('token', token),
      headers := jsonb_build_object('Content-Type', 'application/x-www-form-urlencoded'),
      body := '{}'::jsonb
    );
    delete from vault.secrets where name = 'google_refresh_' || hid;
  end if;
  delete from app_private.google_links where household_id = hid;
  delete from app_private.google_deleted where household_id = hid;
  perform set_config('app.google_sync', 'on', true);
  update public.events
    set google_event_id = null, google_synced_at = null, google_updated = null
    where household_id = hid and google_event_id is not null;
end;
$$;

revoke all on function public.google_connect_start() from public;
revoke all on function public.google_status() from public;
revoke all on function public.google_sync_now() from public;
revoke all on function public.google_disconnect() from public;
grant execute on function public.google_connect_start() to anon, authenticated;
grant execute on function public.google_status() to anon, authenticated;
grant execute on function public.google_sync_now() to anon, authenticated;
grant execute on function public.google_disconnect() to anon, authenticated;

-- ---------- כל דקה, רק כשיש חיבור פעיל ----------

select cron.schedule(
  'google-sync',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://jooyitcfpwuazgwzrrnn.supabase.co/functions/v1/google-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'google_sync_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from app_private.google_links where status = 'active');
  $$
);
