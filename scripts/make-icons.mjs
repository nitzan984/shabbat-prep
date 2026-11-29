/**
 * אייקון האפליקציה: בית עם לב, לבן על הצבע הראשי. מקור אחד לכל הגדלים.
 * pnpm icons  (צריך Chromium של Playwright, או PW_CHROMIUM_PATH לדפדפן קיים)
 *
 * מייצר: public/favicon.svg, public/icons/*.png, ובאנדרואיד את אייקוני ההפעלה
 * (רגיל, עגול, ושכבה קדמית לאייקון מסתגל) ואת מסכי הפתיחה.
 */
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { chromium } from '@playwright/test'

const BG = '#3B5BDB'
const FG = '#FFFFFF'
const ROOT = new URL('..', import.meta.url).pathname
const RES = join(ROOT, 'android/app/src/main/res')

/** הבית מאייקון הכותרת באפליקציה (viewBox 24), בקו עבה מעט יותר */
function glyph(cx, cy, size) {
  // הצורה תופסת בערך 19 יחידות (כולל עובי הקו), ממורכזת סביב (12,12)
  const s = size / 19
  return `<g transform="translate(${cx - 12 * s} ${cy - 12 * s}) scale(${s})" fill="none" stroke="${FG}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3.5 10.5 12 3.5l8.5 7"/>
    <path d="M5.5 9v11.5h13V9"/>
    <path d="M12 17.6s-3-1.8-3-3.8a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2-3 3.8-3 3.8z" fill="${FG}" stroke="none"/>
  </g>`
}

/**
 * shape: square (מלא עד הקצה), rounded (ריבוע מעוגל), circle, none (שקוף, לשכבה הקדמית)
 * glyph: גודל הבית כחלק מהצלע הקצרה
 */
function iconSvg(w, h, { shape, glyph: frac, radius = 0.22, margin = 0 }) {
  const m = margin * Math.min(w, h)
  let bg = ''
  if (shape === 'square') bg = `<rect width="${w}" height="${h}" fill="${BG}"/>`
  if (shape === 'rounded') {
    const side = Math.min(w, h) - 2 * m
    bg = `<rect x="${m}" y="${m}" width="${w - 2 * m}" height="${h - 2 * m}" rx="${side * radius}" fill="${BG}"/>`
  }
  if (shape === 'circle') bg = `<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 2 - m}" fill="${BG}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bg}${glyph(w / 2, h / 2, Math.min(w, h) * frac)}</svg>`
}

const ANDROID_DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }

/** [קובץ, רוחב, גובה, אפשרויות] */
const targets = [
  ['public/icons/icon-192.png', 192, 192, { shape: 'rounded', glyph: 0.58 }],
  ['public/icons/icon-512.png', 512, 512, { shape: 'rounded', glyph: 0.58 }],
  // maskable: הטלפון חותך לצורה משלו, אז הבית בתוך האזור הבטוח (עיגול של 80%)
  ['public/icons/maskable-512.png', 512, 512, { shape: 'square', glyph: 0.46 }],
  // iOS מעגל את הפינות בעצמו
  ['public/icons/apple-touch-icon.png', 180, 180, { shape: 'square', glyph: 0.56 }],
]

for (const [name, scale] of Object.entries(ANDROID_DENSITIES)) {
  const icon = 48 * scale
  const layer = 108 * scale
  targets.push(
    [`android/app/src/main/res/mipmap-${name}/ic_launcher.png`, icon, icon, { shape: 'rounded', glyph: 0.5, radius: 0.18, margin: 0.04 }],
    [`android/app/src/main/res/mipmap-${name}/ic_launcher_round.png`, icon, icon, { shape: 'circle', glyph: 0.48, margin: 0.04 }],
    // אייקון מסתגל: הרקע הוא הצבע (values/ic_launcher_background.xml), וזו השכבה הקדמית השקופה.
    // רואים רק עיגול של 66 מתוך 108, אז הבית קטן יחסית לשכבה
    [`android/app/src/main/res/mipmap-${name}/ic_launcher_foreground.png`, layer, layer, { shape: 'none', glyph: 0.4 }],
  )
}

// מסכי הפתיחה באנדרואיד: כל הקבצים הקיימים, באותו גודל
for (const dir of (await readdir(RES)).filter((d) => d === 'drawable' || /^drawable-(land|port)-/.test(d))) {
  const files = await readdir(join(RES, dir))
  if (!files.includes('splash.png')) continue
  const land = dir.includes('land') || dir === 'drawable'
  const sizes = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] }
  const [short, long] = sizes[dir.split('-').pop()] ?? sizes.mdpi
  const [w, h] = land ? [long, short] : [short, long]
  targets.push([`android/app/src/main/res/${dir}/splash.png`, w, h, { shape: 'square', glyph: 0.26 }])
}

await writeFile(join(ROOT, 'public/favicon.svg'), iconSvg(512, 512, { shape: 'rounded', glyph: 0.58 }) + '\n')
await writeFile(
  join(RES, 'values/ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`,
)

const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {})
for (const [file, w, h, options] of targets) {
  // דף חדש בגודל המדויק לכל קובץ: שינוי גודל באותו דף משאיר שאריות מהציור הקודם
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
  await page.setContent(
    `<!doctype html><html><head><style>html,body{margin:0;overflow:hidden;background:transparent}svg{display:block}</style></head><body>${iconSvg(w, h, options)}</body></html>`,
  )
  const out = join(ROOT, file)
  await mkdir(dirname(out), { recursive: true })
  await page.screenshot({ path: out, omitBackground: true })
  await page.close()
  console.log(`${file} ${w}×${h}`)
}
await browser.close()
