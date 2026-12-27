export type DealMethod = { id: number; name: string }

/** 金額は円。空は「分からない」、0は「本当に0」 */
export type Order = {
  id: number
  isPurchase: boolean
  shippingId: number | null
  dealMethodId: number | null
  title: string | null
  price: number | null
  fee: number | null
  shippingFeeDistributionRatio: number | null
  externalOrderNumber: string | null
  memo: string | null
  /** 取引の日時（ISO 8601） */
  createdAt: string | null
}

export type Shipping = { id: number; price: number | null }
export type OrderItem = { orderId: number; unitId: number }

export type OrderListItem = Order & {
  dealMethod: string | null
  /** 配送1件ごとの送料。同じ配送の取引すべてで同じ値 */
  shippingPrice: number | null
  /** 送料のうち、この取引の取り分 */
  shippingShare: number | null
  /** 販売で、買い手が送料を別に払ったか。売り手の負担なら、売却益から送料を引く */
  buyerPaysShipping: boolean
  unitIds: number[]
}

export type OrderList = { orders: OrderListItem[]; dealMethods: DealMethod[] }

/** 比率の合計で割って割り振る。合計が1からずれていても全額が割り振られる */
export const orderDistribute = (
  amount: number | null,
  ratio: number | null,
  ratios: (number | null)[],
): number | null => {
  if (amount === null || ratio === null) return null
  let sum = 0
  for (const r of ratios) {
    if (r === null) return null
    sum += r
  }
  return sum === 0 ? null : (amount * ratio) / sum
}

/** 取引ごとの送料の取り分。配送の無い取引は0、送料が分からなければ null */
export const orderShippingShares = (orders: Order[], shippings: Shipping[]): Map<number, number | null> => {
  const prices = new Map(shippings.map((s) => [s.id, s.price]))
  const ratios = new Map<number, (number | null)[]>()
  for (const o of orders) {
    if (o.shippingId === null) continue
    const list = ratios.get(o.shippingId)
    if (list) list.push(o.shippingFeeDistributionRatio)
    else ratios.set(o.shippingId, [o.shippingFeeDistributionRatio])
  }
  return new Map(
    orders.map((o) => [
      o.id,
      o.shippingId === null
        ? 0
        : orderDistribute(
            prices.get(o.shippingId) ?? null,
            o.shippingFeeDistributionRatio,
            ratios.get(o.shippingId) ?? [],
          ),
    ]),
  )
}

/**
 * 販売の送料を、買い手が落札額とは別に払う取引方法か。ヤフオクは買い手、メルカリ・ラクマなどは売り手の負担とする。
 * 取引ごとの記録が無いための仮の見分け方（docs/issues.md）
 */
export const orderBuyerPaysShipping = (isPurchase: boolean, dealMethod: string | null): boolean =>
  !isPurchase && dealMethod !== null && /オークション|ヤフオク/.test(dealMethod)

export const orderBuildList = (input: {
  orders: Order[]
  shippings: Shipping[]
  items: OrderItem[]
  dealMethods: DealMethod[]
}): OrderListItem[] => {
  const shares = orderShippingShares(input.orders, input.shippings)
  const prices = new Map(input.shippings.map((s) => [s.id, s.price]))
  const methods = new Map(input.dealMethods.map((m) => [m.id, m.name]))
  const units = new Map<number, number[]>()
  for (const i of input.items) {
    const list = units.get(i.orderId)
    if (list) list.push(i.unitId)
    else units.set(i.orderId, [i.unitId])
  }
  return input.orders.map((o) => {
    const dealMethod = o.dealMethodId === null ? null : (methods.get(o.dealMethodId) ?? null)
    return {
      ...o,
      dealMethod,
      shippingPrice: o.shippingId === null ? null : (prices.get(o.shippingId) ?? null),
      shippingShare: shares.get(o.id) ?? null,
      buyerPaysShipping: orderBuyerPaysShipping(o.isPurchase, dealMethod),
      unitIds: units.get(o.id) ?? [],
    }
  })
}

export const orderHasDealMethodNamed = (methods: DealMethod[], name: string): boolean => {
  const key = name.trim().toLowerCase()
  return methods.some((m) => m.name.trim().toLowerCase() === key)
}
