import { expect, test } from 'vitest'
import { convertBookmarks, convertReserved } from './convert'

test('ブックマークを下の階層も含めて取り出し、同じページの重複を除く', () => {
  const rows = convertBookmarks({
    children: [
      { name: ' 商品A ', url: 'https://example.com/a?utm_source=x', date_added: '13357533068370562' },
      { name: 'フォルダ', children: [{ name: '商品B', url: 'https://example.com/b' }] },
      { name: '商品A', url: 'https://example.com/a' },
      { name: '設定', url: 'chrome://settings' },
    ],
  })
  expect(rows.map((r) => [r.title, r.url])).toEqual([
    ['商品A', 'https://example.com/a'],
    ['商品B', 'https://example.com/b'],
  ])
  expect(rows[0]?.added_at?.slice(0, 7)).toBe('2024-04')
})

test('予約済みの表を読み、発売予定を月にする', () => {
  const md = '# 見出し\n\n| 発売予定 | 購入先 | メーカー | 商品名 |\n| --- | --- | --- | --- |\n| 2025年7月 | 店A |  | 商品C |\n'
  expect(convertReserved(md)).toMatchObject([
    { title: '商品C', shop: '店A', maker: null, release_month: '2025-07', status: 'reserved' },
  ])
})

test('想定と違う表は、黙って読み飛ばさずに止める', () => {
  expect(() => convertReserved('| 商品名 |\n| --- |\n')).toThrow()
  expect(() => convertReserved('| 発売予定 | 購入先 | メーカー | 商品名 |\n| 未定 | a | b | c |')).toThrow('未定')
})
