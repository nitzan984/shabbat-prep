/**
 * send-reminders: נקראת כל דקה מ־pg_cron (ראו migrations/20261128223034_reminders_cron.sql).
 * לוקחת מהמסד את התזכורות שהגיע זמנן ושולחת אותן בהתראות Push.
 * בהרצה הראשונה יוצרת מפתחות VAPID: הפרטי נשמר ב־Vault, הציבורי בטבלת settings.
 */
import postgres from 'npm:postgres@3.4.5'
import webpush from 'npm:web-push@3.6.7'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 })

const NAMES: Record<string, string> = { shir: 'שיר', michal: 'מיכל', eitan: 'איתן', amit: 'עמית', achem: 'אצ׳ם', nisan: 'ניסן', tamar: 'תמר' }

interface Due {
  subscription_id: string
  endpoint: string
  p256dh: string
  auth: string
  event_id: string
  title: string
  person: string | null
  start_time: string
  occurs_on: string
  lead_minutes: number
}

async function vaultSecret(name: string): Promise<string | null> {
  const rows = await sql`select decrypted_secret from vault.decrypted_secrets where name = ${name}`
  return (rows[0]?.decrypted_secret as string | undefined) ?? null
}

async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const privateKey = await vaultSecret('vapid_private_key')
  const pub = await sql`select value from app_private.settings where key = 'vapid_public_key'`
  if (privateKey && pub[0]) return { publicKey: pub[0].value as string, privateKey }

  const keys = webpush.generateVAPIDKeys()
  await sql.begin(async (tx) => {
    await tx`select vault.create_secret(${keys.privateKey}, 'vapid_private_key')`
    await tx`insert into app_private.settings (key, value) values ('vapid_public_key', ${keys.publicKey})
             on conflict (key) do update set value = excluded.value`
  })
  return keys
}

function message(r: Due) {
  const time = r.start_time.slice(0, 5)
  const who = r.person ? NAMES[r.person] ?? '' : 'כל המשפחה'
  const when = r.lead_minutes === 0 ? 'עכשיו' : `בעוד ${r.lead_minutes} דקות`
  return {
    title: `${r.title} · ${time}`,
    body: `${who} · ${when}`,
    tag: `event-${r.event_id}-${r.occurs_on}`,
    url: '/#/week',
  }
}

Deno.serve(async (req) => {
  const expected = await vaultSecret('reminders_cron_secret')
  if (!expected || req.headers.get('x-cron-secret') !== expected) {
    return new Response('forbidden', { status: 403 })
  }

  const keys = await vapidKeys()
  webpush.setVapidDetails('https://shabbat-prep-two.vercel.app', keys.publicKey, keys.privateKey)

  const due = (await sql`select * from app_private.claim_due_reminders()`) as unknown as Due[]
  let sent = 0
  const gone: string[] = []

  await Promise.all(
    due.map(async (r) => {
      try {
        await webpush.sendNotification(
          { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
          JSON.stringify(message(r)),
          { TTL: 30 * 60, urgency: 'high' },
        )
        sent++
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode
        // הטלפון ביטל את ההרשמה (הסירו את האפליקציה או חסמו התראות)
        if (status === 404 || status === 410) gone.push(r.subscription_id)
        else console.error('push failed', status, (error as Error).message)
      }
    }),
  )

  if (gone.length) await sql`delete from public.push_subscriptions where id = any(${gone}::uuid[])`

  return Response.json({ due: due.length, sent, removed: gone.length })
})
