import { expect, test } from 'vitest'
import { convert } from './convert'
import { cellToText, SHEET_NAMES, type RawSheet, type SheetName } from './read'

const COLUMNS: Record<SheetName, string[]> = {
  shippings: ['id', 'price', 'memo'],
  deal_methods: ['id', 'name'],
  orders: ['id', 'is-purchase', 'shipping-id', 'deal-method-id', 'title', 'price', 'shipping-fee-distribution-ratio', 'created-at', 'システム利用料'],
  order_id_other_platform_order_id: ['id', 'order-id', 'other-platform-order-id', 'memo'],
  order_item: ['id', 'order-id', 'item-id'],
  items: ['id', 'item-type-id', 'name', 'maker', 'status-rank', 'status-comment', 'purchase-cost-distribution-ratio', 'can-sell', 'is-labeled', 'memo'],
  item_types: ['id', 'name'],
  sale: ['id', 'order_id', 'item-id', 'memo'],
}

const sheets = (data: Partial<Record<SheetName, Record<string, string>[]>>) =>
  Object.fromEntries(
    SHEET_NAMES.map((name): [SheetName, RawSheet] => [
      name,
      {
        name,
        columns: COLUMNS[name],
        rows: (data[name] ?? []).map((row, i) => ({
          rowNumber: i + 2,
          values: Object.fromEntries(COLUMNS[name].map((c) => [c, row[c] ?? null])),
        })),
      },
    ]),
  ) as Record<SheetName, RawSheet>

const purchase = { id: '1', 'is-purchase': 'TRUE', title: '購入', price: '10.5', 'システム利用料': '0', 'created-at': '2024-01-01 08:00:00' }
const sale = { id: '2', 'is-purchase': 'FALSE', title: '販売', price: '1000', 'システム利用料': '88' }

test('番号だけ先に振った行は取り込まない', () => {
  const result = convert(sheets({
    orders: [purchase, { id: '9', 'is-purchase': 'TRUE', 'shipping-fee-distribution-ratio': '1' }],
    items: [{ id: '1', name: '品' }, { id: '2', 'can-sell': 'FALSE', 'is-labeled': 'FALSE' }],
    shippings: [{ id: '1', price: '0' }, { id: '2' }],
    order_id_other_platform_order_id: [{ id: '1', 'order-id': '9' }],
  }), 1)

  expect(result.orders.map((o) => o.id)).toEqual([1])
  expect(result.units.map((u) => u.id)).toEqual([1])
  expect(result.shippings).toEqual([{ id: 1, owner_id: 1, price: 0, memo: null }])
})

test('日時は日本時間として、金額は誤差の出ない文字列のまま渡す', () => {
  const [order] = convert(sheets({ orders: [purchase] }), 1).orders

  expect(order).toMatchObject({ created_at: '2024-01-01 08:00:00+09:00', price: '10.5', fee: 0 })
})

test('2つのシートのメモは、同じ文を1つにまとめ、違う文を改行でつなぐ', () => {
  const [order] = convert(sheets({
    orders: [sale],
    order_id_other_platform_order_id: [{ id: '1', 'order-id': '2', 'other-platform-order-id': '0012', memo: 'あ' }],
    sale: [{ id: '1', order_id: '2', memo: 'あ' }, { id: '2', order_id: '2', memo: 'い' }],
  }), 1).orders

  expect(order).toMatchObject({ memo: 'あ\nい', external_order_number: '0012', fee: 88 })
})

test('個体の無い販売には、予約済みの番号と重ならない個体を足す', () => {
  const result = convert(sheets({
    orders: [sale],
    items: [{ id: '1', name: '品' }, { id: '7' }],
    order_item: [{ id: '1', 'order-id': '2' }],
  }), 1)

  expect(result.order_items).toEqual([{ id: 1, owner_id: 1, order_id: 2, unit_id: 8 }])
  expect(result.units.at(-1)).toMatchObject({ id: 8, status_rank: null, memo: null })
})

test('想定と違う値は、埋めずに行を示して止める', () => {
  expect(() => convert(sheets({ orders: [purchase], order_item: [{ id: '1', 'order-id': '1' }] }), 1)).toThrow('購入の取引に個体が無い')
  expect(() => convert(sheets({ orders: [{ ...purchase, price: '4,400' }] }), 1)).toThrow('2行目の price')
  expect(() => convert(sheets({
    orders: [purchase],
    order_id_other_platform_order_id: ['a', 'b'].map((n, i) => ({ id: String(i), 'order-id': '1', 'other-platform-order-id': n })),
  }), 1)).toThrow('重複している')
})

test('セルの値を、見えているとおりの文字列にする', () => {
  expect(cellToText(new Date('2024-01-01T21:58:59.999Z'))).toBe('2024-01-01 21:59:00')
  expect(cellToText({ formula: 'A1', result: 12 })).toBe('12')
  expect(cellToText({ error: '#N/A' })).toBe('#N/A')
  expect(cellToText(false)).toBe('FALSE')
  expect(cellToText('')).toBeNull()
})
