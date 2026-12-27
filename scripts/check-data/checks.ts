// データの完全さの検査（設計 4.3節）。DB には触れず、読み込んだ行だけを見る

import { skuHasValidJan } from '../../src/server/domains/sku/logic'

export type OrderRow = {
  id: number; is_purchase: boolean; shipping_id: number | null; deal_method_id: number | null; title: string | null
  price: number | null; fee: number | null; shipping_fee_distribution_ratio: number | null
  external_order_number: string | null; memo: string | null; created_at: Date | null
}
export type UnitRow = {
  id: number; sku_id: number | null; parent_unit_id: number | null; kind: 'normal' | 'uninspected' | 'unmanaged'
  status_rank: number | null; status_comment: string | null; purchase_cost_distribution_ratio: number | null; memo: string | null
}
export type Data = {
  orders: OrderRow[]
  units: UnitRow[]
  order_items: { id: number; order_id: number; unit_id: number }[]
  shippings: { id: number; price: number | null; memo: string | null }[]
  skus: { id: number; name: string; maker: string | null; jan: string | null; category_id: number | null }[]
  categories: { id: number; name: string }[]
  deal_methods: { id: number; name: string }[]
}

export const GROUPS = ['矛盾', '按分', 'ひも付け', '表記', '空欄'] as const
export type Finding = { group: (typeof GROUPS)[number]; name: string; ids: string[] }

const groupBy = <T, K>(rows: T[], key: (row: T) => K | null) => {
  const map = new Map<K, T[]>()
  for (const row of rows) {
    const k = key(row)
    if (k === null) continue
    const list = map.get(k)
    if (list) list.push(row)
    else map.set(k, [row])
  }
  return map
}

/** 表記の違いをならした形。空白・大文字小文字・全角半角・区切りの記号を無視する */
const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\s・.\-_()]/g, '')

/** 比率の組のうち、割り振れないもの（空がある、合計が0以下）と、合計が1でないもの */
const ratioProblems = (label: string, groups: Map<number, (number | null)[]>) => {
  const broken: string[] = []
  const notOne: string[] = []
  for (const [id, ratios] of groups) {
    const sum = ratios.reduce<number>((a, r) => a + (r ?? 0), 0)
    if (ratios.includes(null) || sum <= 0) broken.push(`${label}${id}`)
    // 小数の足し算の誤差は、ずれに数えない
    else if (Math.abs(sum - 1) > 1e-9) notOne.push(`${label}${id}`)
  }
  return { broken, notOne }
}

const ratios = <T>(groups: Map<number, T[]>, ratio: (row: T) => number | null) =>
  new Map([...groups].map(([id, rows]) => [id, rows.map(ratio)]))

export const runChecks = (data: Data): Finding[] => {
  const orders = new Map(data.orders.map((o) => [o.id, o]))
  const units = new Map(data.units.map((u) => [u.id, u]))
  const itemsByOrder = groupBy(data.order_items, (i) => i.order_id)
  const itemsByUnit = groupBy(data.order_items, (i) => i.unit_id)
  const children = groupBy(data.units, (u) => u.parent_unit_id)
  const ordersByShipping = groupBy(data.orders, (o) => o.shipping_id)

  const ordersOf = (unit: UnitRow, isPurchase: boolean) =>
    [...new Set((itemsByUnit.get(unit.id) ?? []).map((i) => i.order_id))]
      .flatMap((id) => orders.get(id) ?? [])
      .filter((o) => o.is_purchase === isPurchase)

  /** 親をたどる。輪になっていれば null */
  const ancestors = (unit: UnitRow) => {
    const list: UnitRow[] = []
    const seen = new Set([unit.id])
    let parent = unit.parent_unit_id === null ? undefined : units.get(unit.parent_unit_id)
    while (parent) {
      if (seen.has(parent.id)) return null
      seen.add(parent.id)
      list.push(parent)
      parent = parent.parent_unit_id === null ? undefined : units.get(parent.parent_unit_id)
    }
    return list
  }
  const soldBeforeBought = (unit: UnitRow) => {
    const bought = ordersOf(unit, true)[0]?.created_at
    return !!bought && ordersOf(unit, false).some((o) => o.created_at && o.created_at < bought)
  }

  const purchase = ratioProblems('取引', new Map(
    [...itemsByOrder]
      .filter(([id]) => orders.get(id)?.is_purchase)
      .map(([id, items]) => [id, items.map((i) => units.get(i.unit_id)?.purchase_cost_distribution_ratio ?? null)]),
  ))
  const shipping = ratioProblems('配送', ratios(ordersByShipping, (o) => o.shipping_fee_distribution_ratio))
  const child = ratioProblems('個体', ratios(children, (u) => u.purchase_cost_distribution_ratio))

  // 在庫に数える個体だけを見る（仮の行と、ばらした親を除く）
  const leaves = data.units.filter((u) => u.kind === 'normal' && !children.has(u.id))
  const makers = groupBy([...new Set(data.skus.flatMap((s) => s.maker ?? []))], normalize)
  const untrimmed = (label: string, rows: { id: number }[]) =>
    rows.filter((row) => Object.values<unknown>(row).some((v) => typeof v === 'string' && v !== v.trim())).map((r) => `${label}${r.id}`)

  const pick = <T extends { id: number }>(label: string, rows: T[], test: (row: T) => boolean) =>
    rows.filter(test).map((r) => `${label}${r.id}`)
  const duplicated = <T extends { id: number }>(label: string, rows: T[], key: (row: T) => string) =>
    [...groupBy(rows, key).values()].filter((g) => g.length > 1).map((g) => `${label}${g.map((r) => r.id).join('・')}`)
  const finding = (group: Finding['group'], name: string, ids: string[]): Finding => ({ group, name, ids })

  return [
    finding('矛盾', '1個の個体に、販売が2件以上ある', pick('個体', data.units, (u) => ordersOf(u, false).length > 1)),
    finding('矛盾', '1個の個体に、購入が2件以上ある', pick('個体', data.units, (u) => ordersOf(u, true).length > 1)),
    finding('矛盾', '同じ取引と個体の対応が、重複している', duplicated('対応', data.order_items, (i) => `${i.order_id}/${i.unit_id}`)),
    finding('矛盾', '子と親の両方に、販売が付いている', pick('個体', data.units, (u) =>
      ordersOf(u, false).length > 0 && (ancestors(u) ?? []).some((a) => ordersOf(a, false).length > 0))),
    finding('矛盾', '子の個体に、購入が付いている', pick('個体', data.units, (u) => u.parent_unit_id !== null && ordersOf(u, true).length > 0)),
    finding('矛盾', '親子の関係が輪になっている', pick('個体', data.units, (u) => ancestors(u) === null)),
    finding('矛盾', '仮の行に、販売か品目が付いている', pick('個体', data.units, (u) =>
      u.kind !== 'normal' && (u.sku_id !== null || ordersOf(u, false).length > 0))),
    finding('矛盾', '販売の日時が、購入より前になっている', pick('個体', data.units, soldBeforeBought)),
    finding('矛盾', '購入に手数料が付いている', pick('取引', data.orders, (o) => o.is_purchase && o.fee !== null && o.fee !== 0)),
    finding('矛盾', '金額か手数料が、負か、手数料の方が大きい', pick('取引', data.orders, (o) =>
      (o.price ?? 0) < 0 || (o.fee ?? 0) < 0 || (o.price !== null && (o.fee ?? 0) > o.price))),

    finding('按分', '購入額を割り振れない（比率が空か、合計が0）', purchase.broken),
    finding('按分', '送料を割り振れない（比率が空か、合計が0）', shipping.broken),
    finding('按分', '親の原価を割り振れない（比率が空か、合計が0）', child.broken),
    finding('按分', '購入額の比率の合計が1でない', purchase.notOne),
    finding('按分', '送料の比率の合計が1でない', shipping.notOne),
    finding('按分', '子の比率の合計が1でない', child.notOne),

    finding('ひも付け', '個体が1つも付いていない取引', pick('取引', data.orders, (o) => !itemsByOrder.has(o.id))),
    finding('ひも付け', 'どの取引からも使われていない配送', pick('配送', data.shippings, (s) => !ordersByShipping.has(s.id))),
    finding('ひも付け', '購入の取引が無い個体（子を除く）', pick('個体', data.units, (u) =>
      u.parent_unit_id === null && ordersOf(u, true).length === 0)),

    finding('表記', '前後に余分な空白・改行がある', [
      ...untrimmed('取引', data.orders), ...untrimmed('個体', data.units), ...untrimmed('配送', data.shippings),
      ...untrimmed('品目', data.skus), ...untrimmed('分類', data.categories), ...untrimmed('取引方法', data.deal_methods),
    ]),
    finding('表記', '名前が同じ品目（メーカー・分類も同じ）', duplicated('品目', data.skus, (s) =>
      [normalize(s.name), normalize(s.maker ?? ''), s.category_id].join('/'))),
    finding('表記', '品目のJANの桁数か、検査用の数字が合わない', pick('品目', data.skus, (s) => s.jan !== null && !skuHasValidJan(s.jan))),
    finding('表記', 'JANが同じ品目', duplicated('品目', data.skus.filter((s) => s.jan !== null), (s) => s.jan ?? '')),
    finding('表記', 'メーカー名の揺れ（空白・大小・記号の違い）', [...makers.values()].filter((m) => m.length > 1).map((m) => m.sort().join(' / '))),

    finding('空欄', '購入の日時', pick('取引', data.orders, (o) => o.is_purchase && o.created_at === null)),
    finding('空欄', '販売の日時', pick('取引', data.orders, (o) => !o.is_purchase && o.created_at === null)),
    finding('空欄', '取引のタイトル', pick('取引', data.orders, (o) => !o.title)),
    finding('空欄', '取引の金額', pick('取引', data.orders, (o) => o.price === null)),
    finding('空欄', '販売の手数料', pick('取引', data.orders, (o) => !o.is_purchase && o.fee === null)),
    finding('空欄', '取引方法', pick('取引', data.orders, (o) => o.deal_method_id === null)),
    finding('空欄', '取引の配送', pick('取引', data.orders, (o) => o.shipping_id === null)),
    finding('空欄', '配送の金額', pick('配送', data.shippings, (s) => s.price === null)),
    finding('空欄', '個体の品目', pick('個体', leaves, (u) => u.sku_id === null)),
    finding('空欄', '個体の状態ランク', pick('個体', leaves, (u) => u.status_rank === null)),
    finding('空欄', '中身をまだ登録していない「未検品の残り」', pick('個体', data.units, (u) => u.kind === 'uninspected')),
    finding('空欄', '品目のメーカー', pick('品目', data.skus, (s) => !s.maker)),
    finding('空欄', '品目の分類', pick('品目', data.skus, (s) => s.category_id === null)),
  ]
}
