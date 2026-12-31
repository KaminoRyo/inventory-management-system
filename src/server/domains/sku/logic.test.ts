import { expect, test } from 'vitest'
import { skuHasCategoryNamed, skuHasValidJan, skuNormalizeJan, skuNormalizePageUrl, skuSiteHostOf } from './logic'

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

test('ページのURLから、計測用の値とページ内の位置だけを除く', () => {
  expect(skuNormalizePageUrl(' https://www.Shop.example/a?id=1&utm_source=x&sc_e=y#b ')).toBe('https://www.shop.example/a?id=1')
  expect(['shop.example/a', 'javascript:alert(1)', 'https://u:p@shop.example/', ''].map(skuNormalizePageUrl)).toEqual([
    null, null, null, null,
  ])
  expect(skuSiteHostOf('https://www.shop.example/a')).toBe('shop.example')
  expect(skuSiteHostOf('https://ec.shop.example/a')).toBe('ec.shop.example')
})
