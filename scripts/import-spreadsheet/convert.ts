import type { RawRow, RawSheet, SheetName } from './read'

// スプレッドシートの行を、本番の表の行に変える。設計の 4.2節・5.2節に沿う。
// 推測で値を埋めない。想定と違う値があれば、行を示して止める。

type Row = Record<string, string | number | boolean | null>
export type Converted = {
  categories: Row[]
  deal_methods: Row[]
  shippings: Row[]
  orders: Row[]
  units: Row[]
  order_items: Row[]
}

const cell = (row: RawRow, column: string): string | null => {
  const value = row.values[column]
  if (value === undefined) throw new Error(`列 ${column} が無い`)
  return value
}
const fail = (row: RawRow, column: string, reason: string): never => {
  throw new Error(`${row.rowNumber}行目の ${column}: ${reason}（${JSON.stringify(row.values[column])}）`)
}
const required = <T>(row: RawRow, column: string, value: T | null): T => value ?? fail(row, column, '空にできない')

const integer = (row: RawRow, column: string): number | null => {
  const v = cell(row, column)
  if (v === null) return null
  return /^-?\d+$/.test(v) ? Number(v) : fail(row, column, '整数ではない')
}
/** 誤差を出さないよう、数値にせず文字列のまま渡す */
const decimal = (row: RawRow, column: string): string | null => {
  const v = cell(row, column)
  if (v === null) return null
  return /^-?\d+(\.\d+)?$/.test(v) ? v : fail(row, column, '十進数ではない')
}
const boolean = (row: RawRow, column: string): boolean | null => {
  const v = cell(row, column)
  if (v === null) return null
  return v === 'TRUE' ? true : v === 'FALSE' ? false : fail(row, column, '真偽ではない')
}
/** スプレッドシートの日時は日本時間 */
const japanTime = (row: RawRow, column: string): string | null => {
  const v = cell(row, column)
  if (v === null) return null
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v) ? `${v}+09:00` : fail(row, column, '日時ではない')
}
const id = (row: RawRow) => required(row, 'id', integer(row, 'id'))

/** 番号だけ先に振った行を除く。どれかの列に値があれば、中身のある行とみなす */
const filled = (sheet: RawSheet, ...columns: string[]) =>
  sheet.rows.filter((row) => columns.some((c) => cell(row, c) !== null))

const uniqueBy = (rows: RawRow[], column: string): Map<number, RawRow> => {
  const map = new Map<number, RawRow>()
  for (const row of rows) {
    const key = required(row, column, integer(row, column))
    if (map.has(key)) fail(row, column, '重複している')
    map.set(key, row)
  }
  return map
}

export const convert = (sheets: Record<SheetName, RawSheet>, ownerId: number): Converted => {
  const owner_id = ownerId
  const named = (sheet: RawSheet) =>
    filled(sheet, 'name').map((r) => ({ id: id(r), owner_id, name: required(r, 'name', cell(r, 'name')) }))

  const orderRows = filled(sheets.orders, 'title', 'price', 'shipping-id', 'deal-method-id', 'created-at')
  const orderIds = new Set(orderRows.map(id))

  const numbers = uniqueBy(
    filled(sheets.order_id_other_platform_order_id, 'other-platform-order-id', 'memo'),
    'order-id',
  )
  for (const [orderId, row] of numbers) if (!orderIds.has(orderId)) fail(row, 'order-id', '取引が無い')

  const saleMemos = new Map<number, string[]>()
  for (const row of filled(sheets.sale, 'memo')) {
    const orderId = required(row, 'order_id', integer(row, 'order_id'))
    if (!orderIds.has(orderId)) fail(row, 'order_id', '取引が無い')
    saleMemos.set(orderId, [...(saleMemos.get(orderId) ?? []), required(row, 'memo', cell(row, 'memo'))])
  }

  const orders = orderRows.map((r) => {
    const orderId = id(r)
    const number = numbers.get(orderId)
    const isPurchase = required(r, 'is-purchase', boolean(r, 'is-purchase'))
    const memos = [number ? cell(number, 'memo') : null, ...(saleMemos.get(orderId) ?? [])]
    return {
      id: orderId,
      owner_id,
      is_purchase: isPurchase,
      shipping_id: integer(r, 'shipping-id'),
      deal_method_id: integer(r, 'deal-method-id'),
      title: cell(r, 'title'),
      price: decimal(r, 'price'),
      fee: isPurchase ? 0 : integer(r, 'システム利用料'),
      shipping_fee_distribution_ratio: decimal(r, 'shipping-fee-distribution-ratio'),
      external_order_number: number ? cell(number, 'other-platform-order-id') : null,
      // 同じ文は1つにまとめ、違う文は改行でつなぐ
      memo: [...new Set(memos.filter((m) => m !== null))].join('\n') || null,
      created_at: japanTime(r, 'created-at'),
    }
  })

  // 名前・メーカー・分類・寸法は品目の属性なので、ここでは移さない。品目を割り当てるときに、元のままの写しから使う
  const units: Row[] = filled(
    sheets.items, 'item-type-id', 'name', 'maker', 'status-rank', 'status-comment', 'memo',
  ).map((r) => ({
    id: id(r),
    owner_id,
    status_rank: integer(r, 'status-rank'),
    status_comment: cell(r, 'status-comment'),
    can_sell: boolean(r, 'can-sell'),
    is_labeled: boolean(r, 'is-labeled'),
    purchase_cost_distribution_ratio: decimal(r, 'purchase-cost-distribution-ratio'),
    memo: cell(r, 'memo'),
  }))

  // 購入の記録が無いまま売った個体は、元の対応表で個体が空になっている。個体を足してひも付ける
  const purchases = new Set(orders.filter((o) => o.is_purchase).map((o) => o.id))
  let nextUnitId = Math.max(0, ...sheets.items.rows.map(id)) + 1
  const order_items = filled(sheets.order_item, 'order-id', 'item-id').map((r) => {
    const order_id = required(r, 'order-id', integer(r, 'order-id'))
    let unit_id = integer(r, 'item-id')
    if (unit_id === null) {
      if (purchases.has(order_id)) fail(r, 'item-id', '購入の取引に個体が無い')
      unit_id = nextUnitId++
      units.push({
        id: unit_id, owner_id, status_rank: null, status_comment: null, can_sell: null,
        is_labeled: null, purchase_cost_distribution_ratio: null, memo: null,
      })
    }
    return { id: id(r), owner_id, order_id, unit_id }
  })

  return {
    categories: named(sheets.item_types),
    deal_methods: named(sheets.deal_methods),
    shippings: filled(sheets.shippings, 'price', 'memo').map((r) => ({
      id: id(r), owner_id, price: integer(r, 'price'), memo: cell(r, 'memo'),
    })),
    orders,
    units,
    order_items,
  }
}
