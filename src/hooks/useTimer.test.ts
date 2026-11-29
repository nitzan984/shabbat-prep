import { describe, expect, it } from 'vitest'
import { canAdjust, remainingMs, type TimerState } from './useTimer'

const MIN = 60_000
const now = Date.parse('2026-11-29T10:00:00Z')

describe('remainingMs', () => {
  it('counts down from endAt while running, never below zero', () => {
    const running: TimerState = { status: 'running', durationMs: 10 * MIN, label: null, endAt: now + 90_000 }
    expect(remainingMs(running, now)).toBe(90_000)
    expect(remainingMs(running, now + 5 * MIN)).toBe(0)
  })

  it('uses the stored values when idle, paused or done', () => {
    expect(remainingMs({ status: 'idle', durationMs: 5 * MIN, label: null }, now)).toBe(5 * MIN)
    expect(remainingMs({ status: 'paused', durationMs: 5 * MIN, label: null, remainingMs: 42_000 }, now)).toBe(42_000)
    expect(remainingMs({ status: 'done', durationMs: 5 * MIN, label: null, finishedAt: now }, now)).toBe(0)
  })
})

describe('canAdjust', () => {
  const idle = (minutes: number): TimerState => ({ status: 'idle', durationMs: minutes * MIN, label: null })

  it('does not go below zero or above 10 hours', () => {
    expect(canAdjust(idle(3), now, -5)).toBe(false)
    expect(canAdjust(idle(3), now, -1)).toBe(true)
    expect(canAdjust(idle(598), now, 5)).toBe(false)
  })

  it('keeps at least one second on a running timer', () => {
    const running: TimerState = { status: 'running', durationMs: 10 * MIN, label: null, endAt: now + 30_000 }
    expect(canAdjust(running, now, -1)).toBe(false)
    expect(canAdjust(running, now, 1)).toBe(true)
  })

  it('cannot adjust a finished timer', () => {
    expect(canAdjust({ status: 'done', durationMs: MIN, label: null, finishedAt: now }, now, 1)).toBe(false)
  })
})
