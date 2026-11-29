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
