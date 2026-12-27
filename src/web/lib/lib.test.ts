import { expect, test } from 'vitest'
import { shopSearches } from './shops'
import { findSimilarSkus } from './similar-skus'
import type { UnitListItem } from '../../server/domains/unit/logic'
import { estimateFee } from './fee'
import { day, fromInputTime, fromNumber, toInputTime, yen } from './format'
import { summarizeSales } from './sales-summary'
import { filterUnits, INITIAL_FILTER, sharedShippingRatio } from './unit-filter'

const unit = (id: number, over: Partial<UnitListItem> = {}): UnitListItem => ({
  id,
  skuId: null,
  parentUnitId: null,
  kind: 'normal',
  statusRank: null,
  statusComment: null,
  canSell: null,
  isLabeled: null,
  purchaseCostDistributionRatio: 1,
  memo: null,
  name: `品目${id}`,
  nameSource: 'sku',
  maker: null,
  category: null,
  state: 'held',
  cost: null,
  purchaseOrderId: null,
  purchasedAt: null,
  saleOrderId: null,
  soldAt: null,
  ...over,
})
const ids = (units: UnitListItem[], over: object) =>
  filterUnits(units, { ...INITIAL_FILTER, ...over }).map((u) => u.id)

test('手数料の初期値を取引方法から求め、料率が分からなければ空にする', () => {
  expect(estimateFee('Yahoo!オークション', 1000)).toBe(88)
  expect(estimateFee('メルカリ', 1999)).toBe(199)
  expect(estimateFee('店A', 1000)).toBeNull()
})

test('日時は日本時間で表示し、入力欄との往復で変わらない', () => {
  expect(day('2024-01-01T15:00:00.000Z')).toBe('2024-01-02')
  const input = toInputTime('2024-01-01T15:30:00.000Z')
  expect(input).toBe('2024-01-02T00:30')
  expect(new Date(fromInputTime(input) ?? '').toISOString()).toBe('2024-01-01T15:30:00.000Z')
})

test('金額は全角とカンマを受け付け、空と0を区別する', () => {
  expect([fromNumber('１,２００'), fromNumber(' '), fromNumber('0')]).toEqual([1200, null, 0])
  expect([yen(null), yen(0), yen(1234.5)]).toEqual(['不明', '0円', '1,235円'])
})

test('手元・売却済み・未検品の残りを分け、仮の行を手元に数えない', () => {
  const units = [unit(1), unit(2, { state: 'sold' }), unit(3, { kind: 'uninspected' }), unit(4, { state: 'split' })]
  expect(ids(units, {})).toEqual([1])
  expect(ids(units, { tab: 'sold' })).toEqual([2])
  expect(ids(units, { tab: 'uninspected' })).toEqual([3])
  expect(ids(units, { tab: 'all' })).toEqual([4, 3, 2, 1])
})

test('全角半角や空白の違いを無視して、すべての言葉を含むものを探す', () => {
  const units = [unit(1, { name: 'サンプル ＡＢＣ', maker: 'メーカーX' }), unit(2, { name: 'サンプル' })]
  expect(ids(units, { query: 'abc めーかー' })).toEqual([])
  expect(ids(units, { query: 'abc メーカーx' })).toEqual([1])
  expect(ids(units, { query: '2' })).toEqual([2])
})

test('空のものは、並べ替えの向きによらず最後に置く', () => {
  const units = [unit(1), unit(2, { cost: 100 }), unit(3, { cost: 300 })]
  expect(ids(units, { sort: 'cost', descending: true })).toEqual([3, 2, 1])
  expect(ids(units, { sort: 'cost', descending: false })).toEqual([2, 3, 1])
})

test('同じ配送に足す取引の比率は、既にある取引の平均にする', () => {
  const orders = [
    { id: 1, shippingId: 9, shippingFeeDistributionRatio: 0.4 },
    { id: 2, shippingId: 9, shippingFeeDistributionRatio: 0.6 },
    { id: 3, shippingId: 8, shippingFeeDistributionRatio: 5 },
  ]
  expect(sharedShippingRatio(orders, 1)).toBe(0.5)
  expect(sharedShippingRatio(orders, null)).toBe(1)
  expect(sharedShippingRatio(orders, 99)).toBe(1)
})

test('販売を日本時間の年でまとめ、売却益が不明な販売を別に数える', () => {
  const sale = (soldAt: string, profit: number | null) => ({
    orderId: 1, title: null, dealMethod: null, soldAt, price: 100, fee: 0, shippingShare: 0, buyerPaysShipping: false, cost: 0, profit, units: [],
  })
  const sales = [sale('2023-12-31T16:00:00Z', 10), sale('2024-05-01T00:00:00Z', null), sale('2023-12-31T14:00:00Z', -5)]
  expect(summarizeSales(sales, 4)).toEqual([
    { period: '2024', count: 2, price: 200, profit: 10, unknown: 1 },
    { period: '2023', count: 1, price: 100, profit: -5, unknown: 0 },
  ])
})

const sku = (id: number, name: string, maker: string | null, jan: string | null) => ({
  id, name, maker, jan, categoryId: null, width: null, depth: null, height: null, weight: null,
})

test('同じJAN、同じメーカーと名前、同じ名前の順に、似た品目を出す', () => {
  const skus = [sku(1, '品目 A', 'メーカーB', null), sku(2, '品目A', 'メーカーA', null), sku(3, '別', null, '4901234567894')]
  const find = (over: object) =>
    findSimilarSkus(skus, { id: null, name: '', maker: '', jan: '', ...over }).map((x) => [x.sku.id, x.reason])
  expect(find({ name: '品目a', maker: 'メーカーA', jan: '490-1234-567894' })).toEqual([
    [3, 'jan'], [2, 'makerAndName'], [1, 'name'],
  ])
  expect(find({ id: 2, name: '品目A', maker: 'メーカーA' })).toEqual([[1, 'name']])
  expect(find({ name: '別', jan: '4569951116179' })).toEqual([])
  expect(find({})).toEqual([])
})

test('店はJANで、個人の出品は記号と縮尺を除いた名前で探す', () => {
  const urls = (jan: string | null) =>
    Object.fromEntries(shopSearches({ name: '品目☆A（赤） 1/3.5', jan }).map((s) => [s.name, decodeURIComponent(s.url)]))
  expect(urls('4901234567894')['楽天市場']).toBe('https://search.rakuten.co.jp/search/mall/4901234567894/')
  expect(urls('4901234567894')['メルカリ']).toBe('https://jp.mercari.com/search?keyword=品目 A 赤')
  expect(urls(null)['楽天市場']).toBe('https://search.rakuten.co.jp/search/mall/品目 A 赤/')
})
