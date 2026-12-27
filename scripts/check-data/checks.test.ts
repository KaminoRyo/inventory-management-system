import { expect, test } from 'vitest'
import { runChecks, type Data, type OrderRow, type UnitRow } from './checks'
import { report, toSnapshot } from './report'

const order = (id: number, over: Partial<OrderRow> = {}): OrderRow => ({
  id, is_purchase: true, shipping_id: 1, deal_method_id: 1, title: '取引', price: 1000, fee: 0,
  shipping_fee_distribution_ratio: 1, external_order_number: null, memo: null, created_at: new Date('2024-01-01'), ...over,
})
const unit = (id: number, over: Partial<UnitRow> = {}): UnitRow => ({
  id, sku_id: 1, parent_unit_id: null, kind: 'normal', status_rank: 5, status_comment: null,
  purchase_cost_distribution_ratio: 1, memo: null, ...over,
})
const link = (...pairs: [order: number, unit: number][]) =>
  pairs.map(([order_id, unit_id], i) => ({ id: i + 1, order_id, unit_id }))

/** 問題の無い最小のデータ。1件買っただけ */
const data = (over: Partial<Data> = {}): Data => ({
  orders: [order(1)], units: [unit(1)], order_items: link([1, 1]),
  shippings: [{ id: 1, price: 500, memo: null }],
  skus: [{ id: 1, name: '品目', maker: 'メーカー', jan: null, category_id: 1 }],
  categories: [{ id: 1, name: '分類' }], deal_methods: [{ id: 1, name: '方法' }], ...over,
})
/** 問題が出た検査だけを、名前と行の番号で返す */
const found = (d: Data) => Object.fromEntries(runChecks(d).filter((f) => f.ids.length > 0).map((f) => [f.name, f.ids]))
const sale = (id: number, over: Partial<OrderRow> = {}) =>
  order(id, { is_purchase: false, fee: 100, shipping_id: id, created_at: new Date('2024-02-01'), ...over })
const shippings = (...ids: number[]) => ids.map((id) => ({ id, price: 500, memo: null }))

test('問題の無いデータでは、何も出ない', () => {
  expect(found(data())).toEqual({})
  expect(found(data({ orders: [order(1), sale(2)], order_items: link([1, 1], [2, 1]), shippings: shippings(1, 2) }))).toEqual({})
})

test('販売の重複と、購入より前の販売を見つける', () => {
  expect(found(data({
    orders: [order(1), sale(2), sale(3, { created_at: new Date('2023-01-01') })],
    order_items: link([1, 1], [2, 1], [3, 1]), shippings: shippings(1, 2, 3),
  }))).toEqual({ '1個の個体に、販売が2件以上ある': ['個体1'], '販売の日時が、購入より前になっている': ['個体1'] })
})

test('親をばらした子は、購入が無くても問題にしない。親子の両方の販売は見つける', () => {
  const units = [unit(1), unit(2, { parent_unit_id: 1, purchase_cost_distribution_ratio: 0.1 }), unit(3, { parent_unit_id: 1, purchase_cost_distribution_ratio: 0.9 })]
  expect(found(data({ units }))).toEqual({})
  expect(found(data({
    units, orders: [order(1), sale(2), sale(3)], order_items: link([1, 1], [2, 2], [3, 1]), shippings: shippings(1, 2, 3),
  }))).toEqual({ '子と親の両方に、販売が付いている': ['個体2'] })
})

test('親子の輪で止まらず、見つける', () => {
  const units = [unit(1, { parent_unit_id: 2 }), unit(2, { parent_unit_id: 1 })]
  expect(found(data({ units }))['親子の関係が輪になっている']).toEqual(['個体1', '個体2'])
})

test('比率は、小数の誤差を無視して、合計のずれと割り振れないものを分ける', () => {
  const split = (...rs: (number | null)[]) => found(data({
    units: rs.map((r, i) => unit(i + 1, { purchase_cost_distribution_ratio: r })),
    order_items: link(...rs.map((_, i): [number, number] => [1, i + 1])),
  }))
  expect(split(0.1, 0.2, 0.7)).toEqual({})
  expect(split(0.33, 0.33, 0.33)).toEqual({ '購入額の比率の合計が1でない': ['取引1'] })
  expect(split(0, 0)).toEqual({ '購入額を割り振れない（比率が空か、合計が0）': ['取引1'] })
  expect(split(1, null)).toEqual({ '購入額を割り振れない（比率が空か、合計が0）': ['取引1'] })
})

test('仮の行は、品目や状態ランクの空欄に数えない', () => {
  const units = [unit(1, { kind: 'uninspected', sku_id: null, status_rank: null })]
  expect(found(data({ units }))).toEqual({ '中身をまだ登録していない「未検品の残り」': ['個体1'] })
})

test('余分な空白と、表記の揺れを見つける', () => {
  const sku = { id: 1, name: '品目', maker: 'ABC DEF', jan: null, category_id: 1 }
  expect(found(data({
    orders: [order(1, { external_order_number: 'x1\n' })],
    skus: [sku, { ...sku, id: 2, maker: 'abcdef' }],
  }))).toEqual({
    '前後に余分な空白・改行がある': ['取引1'],
    '名前が同じ品目（メーカー・分類も同じ）': ['品目1・2'],
    'メーカー名の揺れ（空白・大小・記号の違い）': ['ABC DEF / abcdef'],
  })
})

test('JANの誤りと、同じJANの品目を見つける', () => {
  const sku = (id: number, jan: string | null) => ({ id, name: `品目${id}`, maker: 'メーカー', jan, category_id: 1 })
  expect(found(data({ skus: [sku(1, '4901234567894'), sku(2, '4901234567895'), sku(3, null)] }))).toEqual({
    '品目のJANの桁数か、検査用の数字が合わない': ['品目2'],
  })
  expect(found(data({ skus: [sku(1, '4901234567894'), sku(2, '4901234567894')] }))).toEqual({ 'JANが同じ品目': ['品目1・2'] })
})

test('控えと比べ、新しく出た問題と解消した件数だけを出す', () => {
  const before = toSnapshot([{ group: '空欄', name: '取引の金額', ids: ['取引1', '取引2'] }], '2024-01-01')
  expect(report([{ group: '空欄', name: '取引の金額', ids: ['取引2', '取引3'] }], before)).toEqual([
    '■ 空欄', '  取引の金額: 2件 → 2件（新しく 1、解消 1）', '    新しく出た: 取引3',
  ])
  expect(report([{ group: '空欄', name: '取引の金額', ids: ['取引1', '取引2'] }], before)).toEqual(['控えから変わっていない'])
})
