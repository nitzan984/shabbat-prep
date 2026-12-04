/** שם האפליקציה: בכותרת כשאין שם משפחה, ומתחת לאייקון בטלפון */
export const APP_NAME = 'הבית שלנו'

/** השם שנשמר כשהבית נוצר, לפני שהמשפחה קבעה שם משלה */
const PLACEHOLDER_NAMES = new Set(['', 'המשפחה'])

/**
 * הכותרת לפי שם המשפחה: "כהן" → "משפחת כהן". שם שכבר מתחיל ב"משפחת" או ב"בית" נשאר כמו שהוא.
 * null כשאין שם אמיתי (ואז מציגים את שם האפליקציה).
 */
export function familyTitle(name: string | null | undefined): string | null {
  const clean = (name ?? '').trim().replace(/\s+/g, ' ')
  if (PLACEHOLDER_NAMES.has(clean)) return null
  return /^(משפחת|בית)\s/.test(clean) ? clean : `משפחת ${clean}`
}

/** השם לשדה העריכה: "משפחת כהן" → "כהן" */
export function familySurname(name: string | null | undefined): string {
  const clean = (name ?? '').trim()
  return PLACEHOLDER_NAMES.has(clean) ? '' : clean.replace(/^משפחת\s+/, '')
}

/** בני המשפחה שאפשר לשייך אליהם משימות, חוגים ואירועים. */
export const PEOPLE = [
  { id: 'shir', name: 'שיר' },
  { id: 'michal', name: 'מיכל' },
  { id: 'eitan', name: 'איתן' },
  { id: 'amit', name: 'עמית' },
  { id: 'achem', name: 'אצ׳ם' },
  { id: 'nisan', name: 'ניסן' },
  { id: 'tamar', name: 'תמר' },
] as const

export type PersonId = (typeof PEOPLE)[number]['id']

export const isPersonId = (v: unknown): v is PersonId => PEOPLE.some((p) => p.id === v)

export const personName = (id: PersonId | null, fallback = 'בלי שיוך') =>
  id ? (PEOPLE.find((p) => p.id === id)?.name ?? fallback) : fallback

/** סינון לפי אדם: הכל או אדם אחד. */
export type PersonFilter = 'all' | PersonId
