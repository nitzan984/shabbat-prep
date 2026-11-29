import { describe, expect, it } from 'vitest'
import { currentBuild, formatBuildTime } from './update'

describe('formatBuildTime', () => {
  it('shows day.month · hour:minute in Israel time', () => {
    // 22:15 UTC in winter is 00:15 the next day in Israel
    expect(formatBuildTime('2026-11-28T22:15:25.318Z')).toBe('29.11 · 00:15')
    expect(formatBuildTime('2026-07-01T09:05:00Z')).toBe('1.7 · 12:05')
  })
})

describe('currentBuild', () => {
  it('is injected at build time with a commit and a unique id', () => {
    expect(currentBuild.commit).toMatch(/^[0-9a-f]{7}$|^dev$/)
    expect(currentBuild.id.startsWith(`${currentBuild.commit}-`)).toBe(true)
    expect(Number.isNaN(Date.parse(currentBuild.builtAt))).toBe(false)
  })
})
