# מכינים שבת

אפליקציה משפחתית לניהול ההכנות לשבת ולשבוע: ספירה לאחור להדלקת נרות, זמני היום ברחובות (מנהג ספרדי), פרשת השבוע, מזג אוויר, טיימר, מטלות לשבת, רשימה קבועה, מתכונים, משימות לימי השבוע, חוגים ואירועים. הרשימות משותפות לכל המשפחה, וכל משימה אפשר לשייך לשיר, מיכל, איתן, עמית או אצ׳ם.

בטלפון האפליקציה עובדת כמו אפליקציה רגילה (סרגל תחתון עם מסכים), ובאנדרואיד אפשר להתקין אותה מהגדרות ← "התקנת האפליקציה". באייפד ובמחשב מוצג לוח הווידג'טים.

אתר חי: https://shabbat-prep-two.vercel.app

## פקודות

```bash
pnpm install
pnpm dev                # שרת פיתוח
pnpm build              # בדיקת טיפוסים ובנייה
pnpm test               # בדיקות יחידה (Vitest)
pnpm build && pnpm test:e2e   # בדיקות קצה לקצה (Playwright) על ה־build, בגודל טלפון
pnpm test:live          # בדיקה מול Hebcal ו־Open-Meteo האמיתיים
pnpm run deploy:manual  # פריסה ידנית מהמחשב (בדרך כלל לא צריך)
```

## נתונים משותפים

- המסד: Supabase (פרויקט `shabbat-prep`, אזור eu-central-1). הסכמה ב־`supabase/migrations/`.
- גישה רק עם **קוד משפחה**: נשלח בכותרת `x-family-code`, ו־RLS מחזיר רק את השורות של אותה משפחה. במסד שמור רק sha256 של הקוד.
- מצטרפים מהגדרות ← "שליחת קישור הזמנה" (קישור `/#code=...`), או מקלידים את הקוד.
- משתני סביבה (ב־Vercel וב־`.env.local`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` (מפתח publishable, ציבורי מטבעו). לבדיקות החיות גם `TEST_FAMILY_CODE`.
- Vercel Cron (`api/keepalive.ts`) פונה ל־Supabase פעם ביום, כדי שהפרויקט החינמי לא יושהה.

## תזכורות לחוגים ואירועים

- מפעילים בכל טלפון בנפרד: הגדרות ← "תזכורות לחוגים ואירועים". בוחרים כמה זמן לפני ועל מי. אירועים של כל המשפחה מגיעים תמיד.
- באנדרואיד עובד מ־Chrome או מהאפליקציה המותקנת. באייפון רק מהאפליקציה שהותקנה למסך הבית.
- הטלפון נשמר בטבלה `push_subscriptions`, דרך הפונקציות `save_push_subscription` ו־`delete_push_subscription`. שתיהן פועלות רק עם קוד המשפחה.
- pg_cron קורא כל דקה לפונקציית ה־Edge `supabase/functions/send-reminders`. היא לוקחת מ־`claim_due_reminders` את מה שהגיע זמנו, ושולחת התראת Push. תזכורת שפוספסה ביותר מ־5 דקות לא נשלחת באיחור, ואותה תזכורת לא נשלחת פעמיים.
- מפתחות VAPID נוצרים בהרצה הראשונה: הפרטי נשמר ב־Vault, הציבורי בטבלה `app_private.settings`. אין סודות בריפו.
- פריסת הפונקציה: `supabase functions deploy send-reminders --no-verify-jwt`. pg_cron שולח במקום JWT סוד משותף, `x-cron-secret`, שנשמר ב־Vault.

## בדיקות

- **יחידה** (`src/**/*.test.ts`, Vitest): זמנים ושבוע, חוגים חוזרים, בני המשפחה, הטיימר, גרסאות ותזכורות.
- **קצה לקצה** (`e2e/`, Playwright): רצות על ה־build האמיתי בגודל טלפון. השרת, Hebcal ו־Open-Meteo מוחלפים בנתונים קבועים (`e2e/support.ts`), כך שהבדיקות לא נוגעות בנתונים של המשפחה. בודקות שהטיימר נכנס במסך אחד בכמה גדלים, רץ עד הסוף ומצלצל, מסך השבוע והסינון לפי אדם, פס הגרסה החדשה, והגדרות התזכורות.
- מקומית, אם הדפדפן של Playwright לא מותקן: `PW_CHROMIUM_PATH=<נתיב ל־Chromium> pnpm test:e2e`.

## CI/CD

`.github/workflows/ci.yml`:
- **בכל push ו־pull request:** בדיקת טיפוסים, lint, בדיקות יחידה, build ובדיקות קצה לקצה. כשבדיקת קצה לקצה נכשלת, הדוח של Playwright נשמר כ־artifact.
- **ב־push ל־`main`, אחרי שהבדיקות עברו:** מיגרציות חדשות נפרסות ל־Supabase (`supabase db push`), וגם הפונקציה `send-reminders`. צריך שני סודות בריפו (Settings ← Secrets and variables ← Actions): `SUPABASE_ACCESS_TOKEN` (מ־supabase.com/dashboard/account/tokens) ו־`SUPABASE_DB_PASSWORD`. בלעדיהם השלב מדלג ומשאיר הודעה.
- **האתר:** הריפו מחובר ל־Vercel. כל push ל־`main` נפרס אוטומטית ל־production, וכל ענף אחר מקבל כתובת preview משלו.
- שמות קובצי המיגרציה תואמים לגרסאות שרשומות ב־Supabase, כדי ש־`db push` לא ינסה להריץ שוב מה שכבר רץ. מיגרציה חדשה: `supabase migration new <שם>`.

## מבנה

- `src/services/` גישה ל־API עם טיפוסים (Hebcal, Open-Meteo) והמרה למודל של האפליקציה.
- `src/hooks/` התנהגות: stores עם `useSyncExternalStore` (מטלות, רשימה, מתכונים, פריסה, טיימר) ו־server state (`useShabbatWeek`, `useWeather`).
- `src/lib/` לוגיקה טהורה: תאריכים בשעון ישראל, חישוב השבוע, עברית, מטמון שאילתות, צליל.
- `src/components/` תצוגה בלבד.

אין `useEffect` ואין Context: כל state משותף יושב ב־store חיצוני.
נתוני Hebcal נשמרים ב־localStorage לפי תאריך יום שישי ונמשכים מחדש רק כשהשבוע מתחלף. מזג האוויר מתרענן כל 3 שעות.
