import { expect, test } from 'vitest'
import { skuHasCategoryNamed } from './logic'

test('空白と大文字小文字だけが違う分類の名前を、重複とみなす', () => {
  const categories = [{ id: 1, name: 'Poster' }]
  expect(skuHasCategoryNamed(categories, ' poster ')).toBe(true)
  expect(skuHasCategoryNamed(categories, 'poster2')).toBe(false)
})
