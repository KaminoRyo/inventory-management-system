import { expect, test } from 'vitest'
import { wishCleanUrl } from './logic'

test('計測用の印だけを除き、ページを指す部分は残す', () => {
  expect(wishCleanUrl('https://example.com/item?gcode=A-1&utm_source=x&utm_medium=y')).toBe(
    'https://example.com/item?gcode=A-1',
  )
  expect(wishCleanUrl('https://example.com/item/?_buyer=1&t=123&a8=z')).toBe('https://example.com/item/')
})

test('t だけのときは残し、除くものが無ければ書き方を変えない', () => {
  expect(wishCleanUrl('https://example.com/item?t=123')).toBe('https://example.com/item?t=123')
  expect(wishCleanUrl('https://example.com/検索?q=a b')).toBe('https://example.com/検索?q=a b')
})
