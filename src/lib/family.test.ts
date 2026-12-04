import { describe, expect, it } from 'vitest'
import { isPersonId, PEOPLE, personName } from './family'

describe('PEOPLE', () => {
  it('has every family member, in order', () => {
    expect(PEOPLE.map((p) => p.name)).toEqual(['שיר', 'מיכל', 'איתן', 'עמית', 'אצ׳ם', 'ניסן', 'תמר'])
  })

  it('has unique ids', () => {
    expect(new Set(PEOPLE.map((p) => p.id)).size).toBe(PEOPLE.length)
  })
})

describe('isPersonId', () => {
  it('accepts known ids only', () => {
    expect(isPersonId('achem')).toBe(true)
    expect(isPersonId('amit')).toBe(true)
    expect(isPersonId('nisan')).toBe(true)
    expect(isPersonId('tamar')).toBe(true)
    expect(isPersonId('someone')).toBe(false)
    expect(isPersonId(null)).toBe(false)
  })
})

describe('personName', () => {
  it('returns the Hebrew name, or the fallback', () => {
    expect(personName('achem')).toBe('אצ׳ם')
    expect(personName('tamar')).toBe('תמר')
    expect(personName(null)).toBe('בלי שיוך')
    expect(personName(null, 'כל המשפחה')).toBe('כל המשפחה')
  })
})
