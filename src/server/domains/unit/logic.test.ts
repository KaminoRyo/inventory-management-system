import { expect, test } from 'vitest'
import {
  type Unit,
  type UnitLedgerInput,
  type UnitTrade,
  unitBuildDetail,
  unitBuildLedger,
  unitBuildSales,
  unitCanBeRemoved,
  unitCanBeSold,
  unitCanBeSplit,
  unitFindRemainder,
  unitIsSoldBeforePurchase,
  unitReturnToRemainder,
  unitTakeFromRemainder,
} from './logic'

const unit = (id: number, over: Partial<Unit> = {}): Unit => ({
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
  ...over,
})
const trade = (id: number, isPurchase: boolean, unitIds: number[], over: Partial<UnitTrade> = {}): UnitTrade => ({
  id,
  isPurchase,
  title: `取引${id}`,
  dealMethod: null,
  price: 1000,
  fee: 0,
  shippingShare: 0,
  buyerPaysShipping: false,
  createdAt: '2024-01-01T00:00:00.000Z',
  unitIds,
  ...over,
})
const ledger = (units: Unit[], orders: UnitTrade[], over: Partial<UnitLedgerInput> = {}) =>
  unitBuildLedger({ units, orders, skus: [], categories: [], ...over })
const item = (l: ReturnType<typeof ledger>, id: number) => {
  const found = l.items.get(id)
  if (!found) throw new Error(`個体${id}が無い`)
  return found
}

test('原価は、購入額と送料の取り分の合計を比率で割り振る', () => {
  const l = ledger(
    [unit(1, { purchaseCostDistributionRatio: 1 }), unit(2, { purchaseCostDistributionRatio: 3 })],
    [trade(10, true, [1, 2], { price: 1000, shippingShare: 200 })],
  )
  expect(item(l, 1).cost).toBe(300)
  expect(item(l, 2).cost).toBe(900)
})

test('購入額か送料が分からない、または購入の記録が無い個体の原価は不明にする', () => {
  const l = ledger(
    [unit(1), unit(2), unit(3)],
    [trade(10, true, [1], { price: null }), trade(11, true, [2], { shippingShare: null })],
  )
  expect([1, 2, 3].map((id) => item(l, id).cost)).toEqual([null, null, null])
})

test('子の原価は、親の原価を比率で割り振る', () => {
  const l = ledger(
    [unit(1), unit(2, { parentUnitId: 1 }), unit(3, { parentUnitId: 1, purchaseCostDistributionRatio: 4 })],
    [trade(10, true, [1])],
  )
  expect(item(l, 1).state).toBe('split')
  expect([item(l, 2).cost, item(l, 3).cost]).toEqual([200, 800])
  expect(item(l, 2)).toMatchObject({ state: 'held', purchaseOrderId: 10, name: '取引10', nameSource: 'order' })
})

test('親子が輪になっていても止まる', () => {
  const l = ledger([unit(1, { parentUnitId: 2 }), unit(2, { parentUnitId: 1 })], [])
  expect(item(l, 1).cost).toBeNull()
})

test('品目があれば品目の名前、無ければ取引のタイトルで表す', () => {
  const l = ledger([unit(1, { skuId: 5 }), unit(2), unit(3)], [trade(10, true, [1, 2])], {
    skus: [{ id: 5, name: '品目A', maker: 'メーカーA', categoryId: 7 }],
    categories: [{ id: 7, name: '分類A' }],
  })
  expect(item(l, 1)).toMatchObject({ name: '品目A', nameSource: 'sku', maker: 'メーカーA', category: '分類A' })
  expect(item(l, 2)).toMatchObject({ name: '取引10', nameSource: 'order', category: null })
  expect(item(l, 3)).toMatchObject({ name: null, nameSource: null })
})

test('買い手が送料を払った販売では、送料が不明でも売却益から引かない', () => {
  const l = ledger(
    [unit(1), unit(2)],
    [
      trade(10, true, [1, 2]),
      trade(20, false, [1], { price: 3000, fee: 300, shippingShare: 700, buyerPaysShipping: true }),
      trade(21, false, [2], { price: 3000, fee: 300, shippingShare: null, buyerPaysShipping: true }),
    ],
  )
  expect(unitBuildSales(l).map((s) => s.profit)).toEqual([2200, 2200])
})

test('売却益は、売上から手数料・送料・原価を引く', () => {
  const l = ledger(
    [unit(1)],
    [trade(10, true, [1]), trade(20, false, [1], { price: 3000, fee: 300, shippingShare: 700 })],
  )
  expect(item(l, 1)).toMatchObject({ state: 'sold', saleOrderId: 20 })
  expect(unitBuildSales(l)).toMatchObject([{ orderId: 20, cost: 1000, profit: 1000 }])
})

test('原価か手数料が分からない販売の売却益は、不明にする', () => {
  const l = ledger(
    [unit(1), unit(2)],
    [trade(10, true, [2]), trade(20, false, [1]), trade(21, false, [2], { fee: null }), trade(22, false, [])],
  )
  expect(unitBuildSales(l).map((s) => s.profit)).toEqual([null, null, null])
})

test('親を売ると残りの子が売れた扱いになり、先に売った子の原価は二重に数えない', () => {
  const l = ledger(
    [unit(1), unit(2, { parentUnitId: 1 }), unit(3, { parentUnitId: 1, purchaseCostDistributionRatio: 4 })],
    [
      trade(10, true, [1]),
      trade(20, false, [2], { price: 500 }),
      trade(21, false, [1], { price: 2000 }),
    ],
  )
  expect(item(l, 2).saleOrderId).toBe(20)
  expect(item(l, 3)).toMatchObject({ state: 'sold', saleOrderId: 21 })
  expect(unitBuildSales(l).map((s) => [s.cost, s.profit])).toEqual([
    [200, 300],
    [800, 1200],
  ])
})

test('詳細に、同じ取引の個体と子の個体を含める', () => {
  const l = ledger([unit(1), unit(2), unit(3, { parentUnitId: 1 })], [trade(10, true, [1, 2])])
  const detail = unitBuildDetail(l, 1)
  expect(detail?.siblings.map((u) => u.id)).toEqual([2])
  expect(detail?.children.map((u) => u.id)).toEqual([3])
  expect(unitBuildDetail(l, 99)).toBeNull()
})

test('売った個体と仮の行は売れない。ばらした親は売れるが、もう一度ばらせない', () => {
  const l = ledger(
    [unit(1), unit(2, { kind: 'uninspected' }), unit(3), unit(4, { parentUnitId: 3 })],
    [trade(20, false, [1])],
  )
  expect([1, 2, 3, 4].map((id) => unitCanBeSold(item(l, id)))).toEqual([false, false, true, true])
  expect([1, 2, 3, 4].map((id) => unitCanBeSplit(item(l, id)))).toEqual([false, false, false, true])
})

test('送料の負担者が分からない販売は、送料が0のときだけ売却益を出す', () => {
  const l = ledger(
    [unit(1), unit(2)],
    [
      trade(10, true, [1, 2]),
      trade(20, false, [1], { shippingShare: 100, buyerPaysShipping: null }),
      trade(21, false, [2], { shippingShare: 0, buyerPaysShipping: null }),
    ],
  )
  expect(unitBuildSales(l).map((s) => s.profit)).toEqual([null, 500])
})

test('売った個体・ばらした個体・売った親の子は、消してよい個体にしない', () => {
  const l = ledger(
    [unit(1), unit(2), unit(3, { parentUnitId: 2 }), unit(4), unit(5, { parentUnitId: 4 }), unit(6, { kind: 'uninspected' })],
    [trade(20, false, [1]), trade(21, false, [4])],
  )
  expect([1, 2, 3, 4, 5, 6].map((id) => unitCanBeRemoved(item(l, id)))).toEqual([false, false, true, false, false, true])
})

test('消した個体の比率を未検品の残りに戻す', () => {
  expect(unitReturnToRemainder(0.1, 0.2)).toBe(0.3)
  expect(unitReturnToRemainder(0.1, null)).toBe(0.1)
  const l = ledger([unit(1), unit(2, { kind: 'uninspected', purchaseCostDistributionRatio: null }), unit(3, { kind: 'uninspected' })], [])
  expect(unitFindRemainder([...l.items.values()])?.id).toBe(3)
})

test('購入より前の販売を見分け、日時が分からなければ判定しない', () => {
  const l = ledger([unit(1), unit(2)], [trade(10, true, [1])])
  expect(unitIsSoldBeforePurchase(item(l, 1), '2023-12-31T00:00:00.000Z')).toBe(true)
  expect(unitIsSoldBeforePurchase(item(l, 1), '2024-01-02T00:00:00.000Z')).toBe(false)
  expect(unitIsSoldBeforePurchase(item(l, 2), '2023-12-31T00:00:00.000Z')).toBe(false)
})

test('未検品の残りから比率を引き、足りなければ null にする', () => {
  expect(unitTakeFromRemainder(0.3, [0.1, 0.2])).toBe(0)
  expect(unitTakeFromRemainder(0.5, [0.2])).toBe(0.3)
  expect(unitTakeFromRemainder(0.1, [0.2])).toBeNull()
})
