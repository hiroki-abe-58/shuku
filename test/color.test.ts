import { describe, expect, it } from 'vitest'
import { parseColor } from '../src/core/color'

describe('parseColor', () => {
  it('parses six-digit hex', () => {
    expect(parseColor('#ff8000')).toEqual([1, 128 / 255, 0])
  })

  it('expands three-digit hex', () => {
    expect(parseColor('#f80')).toEqual(parseColor('#ff8800'))
  })

  it('ignores the alpha digits', () => {
    expect(parseColor('#ff880080')).toEqual(parseColor('#ff8800'))
    expect(parseColor('#f808')).toEqual(parseColor('#ff8800'))
  })

  it('accepts upper case and surrounding spaces', () => {
    expect(parseColor('  #FF8800 ')).toEqual(parseColor('#ff8800'))
  })

  it('returns the cached value for a repeated colour', () => {
    expect(parseColor('#123456')).toBe(parseColor('#123456'))
  })

  it('throws on something that is not a colour', () => {
    expect(() => parseColor('#12')).toThrow(TypeError)
    expect(() => parseColor('not-a-color')).toThrow(/cannot parse color "not-a-color"/)
  })
})
