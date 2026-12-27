import { expect, test } from 'vitest'
import {
  type Order,
  orderBuildList,
  orderBuyerPaysShipping,
  orderDistribute,
  orderHasDealMethodNamed,
  orderShippingShares,
} from './logic'

const order = (id: number, over: Partial<Order> = {}): Order => ({
  id,
  isPurchase: true,
  shippingId: null,
  dealMethodId: null,
  title: null,
  price: 1000,
  fee: 0,
  shippingFeeDistributionRatio: 1,
  externalOrderNumber: null,
  memo: null,
  createdAt: null,
  ...over,
})

test('比率の合計が1でなくても、全額を割り振る', () => {
  expect(orderDistribute(900, 1, [1, 2])).toBe(300)
  expect(orderDistribute(900, 2, [1, 2])).toBe(600)
})

test('金額か、どれか1つの比率が分からなければ、取り分も分からない', () => {
  expect(orderDistribute(null, 1, [1])).toBeNull()
  expect(orderDistribute(900, 1, [1, null])).toBeNull()
  expect(orderDistribute(900, 0, [0])).toBeNull()
})

test('同じ配送の取引で送料を分け合い、配送の無い取引は0にする', () => {
  const shares = orderShippingShares(
    [order(1, { shippingId: 9 }), order(2, { shippingId: 9 }), order(3), order(4, { shippingId: 8 })],
    [
      { id: 9, price: 800 },
      { id: 8, price: null },
    ],
  )
  expect([...shares]).toEqual([
    [1, 400],
    [2, 400],
    [3, 0],
    [4, null],
  ])
})

test('取引に、取引方法・送料・個体を結び付ける', () => {
  const [row] = orderBuildList({
    orders: [order(1, { shippingId: 9, dealMethodId: 5 })],
    shippings: [{ id: 9, price: 800 }],
    items: [
      { orderId: 1, unitId: 11 },
      { orderId: 1, unitId: 12 },
    ],
    dealMethods: [{ id: 5, name: '店A' }],
  })
  expect(row).toMatchObject({ dealMethod: '店A', shippingPrice: 800, shippingShare: 800, unitIds: [11, 12] })
})

test('ヤフオクの販売だけ、送料を買い手の負担とみなす', () => {
  expect(orderBuyerPaysShipping(false, 'Yahoo!オークション')).toBe(true)
  expect(orderBuyerPaysShipping(true, 'Yahoo!オークション')).toBe(false)
  expect(orderBuyerPaysShipping(false, 'メルカリ')).toBe(false)
  expect(orderBuyerPaysShipping(false, null)).toBe(false)
})

test('空白だけが違う取引方法の名前を、重複とみなす', () => {
  expect(orderHasDealMethodNamed([{ id: 1, name: '店A' }], ' 店a')).toBe(true)
  expect(orderHasDealMethodNamed([{ id: 1, name: '店A' }], '店B')).toBe(false)
})
