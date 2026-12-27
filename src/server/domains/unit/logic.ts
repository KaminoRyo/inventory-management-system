import { orderDistribute } from '../order/logic'

export type UnitKind = 'normal' | 'uninspected' | 'unmanaged'

export type Unit = {
  id: number
  skuId: number | null
  parentUnitId: number | null
  kind: UnitKind
  /** 1〜5。5が最も良い */
  statusRank: number | null
  statusComment: string | null
  canSell: boolean | null
  isLabeled: boolean | null
  purchaseCostDistributionRatio: number | null
  memo: string | null
}

/** held: 手元にある、sold: 売却済み、split: ばらして子の個体に分かれた */
export type UnitState = 'held' | 'sold' | 'split'

export type UnitListItem = Unit & {
  name: string | null
  /** 品目が無く、取引のタイトルで表しているときは order */
  nameSource: 'sku' | 'order' | null
  maker: string | null
  category: string | null
  state: UnitState
  /** 円。端数は丸めない。空は「不明」 */
  cost: number | null
  purchaseOrderId: number | null
  purchasedAt: string | null
  saleOrderId: number | null
  soldAt: string | null
}

export type UnitSale = {
  orderId: number
  title: string | null
  dealMethod: string | null
  soldAt: string | null
  price: number | null
  fee: number | null
  shippingShare: number | null
  buyerPaysShipping: boolean | null
  cost: number | null
  /** 売上 − 手数料 − 売り手が負担した送料 − 原価。どれかが不明なら空 */
  profit: number | null
  units: { id: number; name: string | null }[]
}

export type UnitDetail = {
  unit: UnitListItem
  purchase: UnitTrade | null
  sale: UnitTrade | null
  /** 同じ購入取引の、ほかの個体 */
  siblings: UnitListItem[]
  children: UnitListItem[]
}

export type UnitTrade = {
  id: number
  isPurchase: boolean
  title: string | null
  dealMethod: string | null
  price: number | null
  fee: number | null
  shippingShare: number | null
  /** 空は「分からない」。購入でも空 */
  buyerPaysShipping: boolean | null
  createdAt: string | null
  unitIds: number[]
}

type UnitSku = { id: number; name: string; maker: string | null; categoryId: number | null }

export type UnitLedgerInput = {
  units: Unit[]
  orders: UnitTrade[]
  skus: UnitSku[]
  categories: { id: number; name: string }[]
}

export type UnitLedger = {
  items: Map<number, UnitListItem>
  orders: Map<number, UnitTrade>
  children: Map<number, Unit[]>
}

/** 個体・取引・品目を突き合わせ、名前・状態・原価を求める */
export const unitBuildLedger = (input: UnitLedgerInput): UnitLedger => {
  const units = new Map(input.units.map((u) => [u.id, u]))
  const skus = new Map(input.skus.map((s) => [s.id, s]))
  const categories = new Map(input.categories.map((c) => [c.id, c.name]))
  const purchases = new Map<number, UnitTrade>()
  const sales = new Map<number, UnitTrade>()
  for (const o of input.orders) for (const id of o.unitIds) (o.isPurchase ? purchases : sales).set(id, o)

  const children = new Map<number, Unit[]>()
  for (const u of input.units) {
    if (u.parentUnitId === null) continue
    const list = children.get(u.parentUnitId)
    if (list) list.push(u)
    else children.set(u.parentUnitId, [u])
  }

  const ratio = (u: Unit | undefined) => u?.purchaseCostDistributionRatio ?? null
  const costs = new Map<number, number | null>()
  const costOf = (u: Unit): number | null => {
    const known = costs.get(u.id)
    if (known !== undefined) return known
    costs.set(u.id, null) // 親子が輪になっていても止まるように、先に不明としておく
    let cost: number | null = null
    if (u.parentUnitId !== null) {
      const parent = units.get(u.parentUnitId)
      if (parent) cost = orderDistribute(costOf(parent), ratio(u), (children.get(parent.id) ?? []).map(ratio))
    } else {
      const order = purchases.get(u.id)
      if (order && order.price !== null && order.shippingShare !== null) {
        const ratios = order.unitIds.map((id) => ratio(units.get(id)))
        cost = orderDistribute(order.price + order.shippingShare, ratio(u), ratios)
      }
    }
    costs.set(u.id, cost)
    return cost
  }

  /** 自分か、いちばん近い祖先に付いた取引 */
  const nearest = (u: Unit, trades: Map<number, UnitTrade>): UnitTrade | null => {
    const seen = new Set<number>()
    for (let at: Unit | undefined = u; at && !seen.has(at.id); at = units.get(at.parentUnitId ?? 0)) {
      const found = trades.get(at.id)
      if (found) return found
      seen.add(at.id)
    }
    return null
  }

  const items = new Map<number, UnitListItem>()
  for (const u of input.units) {
    const sku = skus.get(u.skuId ?? 0)
    const purchase = nearest(u, purchases)
    const sale = nearest(u, sales)
    const name = sku?.name ?? purchase?.title ?? sale?.title ?? null
    items.set(u.id, {
      ...u,
      name,
      nameSource: sku ? 'sku' : name === null ? null : 'order',
      maker: sku?.maker ?? null,
      category: categories.get(sku?.categoryId ?? 0) ?? null,
      state: sale ? 'sold' : children.has(u.id) ? 'split' : 'held',
      cost: costOf(u),
      purchaseOrderId: purchase?.id ?? null,
      purchasedAt: purchase?.createdAt ?? null,
      saleOrderId: sale?.id ?? null,
      soldAt: sale?.createdAt ?? null,
    })
  }
  return { items, orders: new Map(input.orders.map((o) => [o.id, o])), children }
}

/** 売れた分の原価。親を売ったときは、先に単体で売った子の分を除く */
const soldCost = (ledger: UnitLedger, id: number, orderId: number): number | null => {
  const children = ledger.children.get(id)
  if (!children) return ledger.items.get(id)?.cost ?? null
  let sum = 0
  for (const child of children) {
    if (ledger.items.get(child.id)?.saleOrderId !== orderId) continue
    const cost = soldCost(ledger, child.id, orderId)
    if (cost === null) return null
    sum += cost
  }
  return sum
}

export const unitBuildSales = (ledger: UnitLedger): UnitSale[] => {
  const sales: UnitSale[] = []
  for (const o of ledger.orders.values()) {
    if (o.isPurchase) continue
    // 個体が付いていない販売は、原価を0ではなく不明とする
    let cost: number | null = o.unitIds.length === 0 ? null : 0
    for (const id of o.unitIds) {
      const part = soldCost(ledger, id, o.id)
      cost = cost === null || part === null ? null : cost + part
    }
    const { price, fee, shippingShare, buyerPaysShipping } = o
    // 負担者が分からなければ、送料が0のときだけ計算できる
    const shipping = buyerPaysShipping ? 0 : buyerPaysShipping === false || shippingShare === 0 ? shippingShare : null
    const profit =
      price === null || fee === null || shipping === null || cost === null ? null : price - fee - shipping - cost
    sales.push({
      orderId: o.id,
      title: o.title,
      dealMethod: o.dealMethod,
      soldAt: o.createdAt,
      price,
      fee,
      shippingShare,
      buyerPaysShipping,
      cost,
      profit,
      units: o.unitIds.map((id) => ({ id, name: ledger.items.get(id)?.name ?? null })),
    })
  }
  return sales
}

export const unitBuildDetail = (ledger: UnitLedger, id: number): UnitDetail | null => {
  const unit = ledger.items.get(id)
  if (!unit) return null
  const purchase = ledger.orders.get(unit.purchaseOrderId ?? 0) ?? null
  const pick = (ids: number[]) => ids.flatMap((i) => ledger.items.get(i) ?? [])
  return {
    unit,
    purchase,
    sale: ledger.orders.get(unit.saleOrderId ?? 0) ?? null,
    siblings: pick((purchase?.unitIds ?? []).filter((i) => i !== id)),
    children: pick((ledger.children.get(id) ?? []).map((c) => c.id)),
  }
}

/** 売れるのは、まだ売っていない通常の個体。ばらした親は、残りの子ごと売れる */
export const unitCanBeSold = (unit: UnitListItem): boolean => unit.kind === 'normal' && unit.state !== 'sold'

export const unitCanBeSplit = (unit: UnitListItem): boolean => unit.kind === 'normal' && unit.state === 'held'

/**
 * 登録を取り消して消してよい個体か。売った個体とばらした個体は、
 * その記録がこの個体を前提にしているので、先に販売・ばらしを取り消す
 */
export const unitCanBeRemoved = (unit: UnitListItem): boolean => unit.state === 'held'

/** 販売が購入より前なら true。どちらかの日時が分からなければ判定しない */
export const unitIsSoldBeforePurchase = (unit: UnitListItem, soldAt: string | null): boolean =>
  soldAt !== null && unit.purchasedAt !== null && Date.parse(soldAt) < Date.parse(unit.purchasedAt)

// 足し引きの誤差を消す。+ 0 は -0 を 0 に直す
const tidy = (ratio: number) => Math.round(ratio * 1e6) / 1e6 + 0

/** 未検品の残りの比率から、足す個体の分を引く。足りなければ null */
export const unitTakeFromRemainder = (remainder: number, taken: number[]): number | null => {
  const rest = tidy(remainder - taken.reduce((a, b) => a + b, 0))
  return rest < 0 ? null : rest
}

/** 取り消した個体の比率を、未検品の残りに戻す */
export const unitReturnToRemainder = (remainder: number, returned: number | null): number =>
  tidy(remainder + (returned ?? 0))

/** 取引の中の「未検品の残り」。比率が空の行は、足し引きできないので使わない */
export const unitFindRemainder = (units: UnitListItem[]): UnitListItem | undefined =>
  units.find((u) => u.kind === 'uninspected' && u.purchaseCostDistributionRatio !== null)
