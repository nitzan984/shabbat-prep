import { describe, expect, it } from 'vitest'
import { keyBytes, LEAD_OPTIONS, pushSupport } from './push'

describe('keyBytes', () => {
  it('decodes base64url without padding', () => {
    // "hello?" in base64 is aGVsbG8/ → base64url aGVsbG8_
    expect(Array.from(keyBytes('aGVsbG8_'))).toEqual([104, 101, 108, 108, 111, 63])
    expect(Array.from(keyBytes('AQ'))).toEqual([1])
  })

  it('decodes a 65-byte VAPID public key', () => {
    const key = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url')
    const bytes = keyBytes(key)
    expect(bytes.length).toBe(65)
    expect(bytes[0]).toBe(4)
  })
})

describe('reminder settings', () => {
  it('offers lead times the server accepts (0–180 minutes)', () => {
    expect(LEAD_OPTIONS.every((m) => m >= 0 && m <= 180)).toBe(true)
  })

  it('reports no support outside a browser', () => {
    expect(pushSupport()).toBe('unsupported')
  })
})
