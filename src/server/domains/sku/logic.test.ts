import { expect, test } from 'vitest'
import { skuHasCategoryNamed, skuHasValidJan, skuNormalizeJan } from './logic'

test('空白と大文字小文字だけが違う分類の名前を、重複とみなす', () => {
  const categories = [{ id: 1, name: 'Poster' }]
  expect(skuHasCategoryNamed(categories, ' poster ')).toBe(true)
  expect(skuHasCategoryNamed(categories, 'poster2')).toBe(false)
})

test('JANの全角と区切りをならす', () => {
  expect(skuNormalizeJan(' ４９０-1234 567894 ')).toBe('4901234567894')
})

test('JANの桁数と、検査用の数字を確かめる', () => {
  expect(['4901234567894', '49968712'].map(skuHasValidJan)).toEqual([true, true])
  expect(['4901234567895', '4901234567984', '490123456789', '', '490123456789x'].some(skuHasValidJan)).toBe(false)
})
