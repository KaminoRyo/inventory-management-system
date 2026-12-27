import { afterAll, beforeAll, expect, test } from 'vitest'
import { db, disconnect } from '../fw/prisma'
import { app } from './route'

const url = new URL(process.env.DATABASE_URL ?? 'postgresql://unset')
if (url.hostname !== '127.0.0.1') throw new Error('使い捨ての DB 以外では流さない。npm run test:db を使う')

const call = async (method: string, path: string, body?: unknown) => {
  const res = await app.request(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  return { status: res.status, body: (await res.json()) as any }
}

const AT = '2024-05-01T12:00:00+09:00'
const purchase = (over: object = {}) => ({
  title: '購入A',
  dealMethodId: shop,
  externalOrderNumber: null,
  memo: null,
  shippingPrice: 200,
  sharedShippingOrderId: null,
  price: 1000,
  createdAt: AT,
  units: [{ purchaseCostDistributionRatio: 1 }],
  ...over,
})
const sale = (unitIds: number[], over: object = {}) => ({
  title: '販売A',
  dealMethodId: shop,
  externalOrderNumber: null,
  memo: null,
  shippingPrice: 300,
  sharedShippingOrderId: null,
  price: 3000,
  fee: 300,
  createdAt: '2024-06-01T12:00:00+09:00',
  unitIds,
  ...over,
})
let shop = 0
let othersSku = 0
let othersUnit = 0

beforeAll(async () => {
  const [me, other] = [
    await db().user.create({ data: { name: '持ち主' } }),
    await db().user.create({ data: { name: '別の人' } }),
  ]
  process.env.OWNER_ID = String(me.id)
  othersSku = (await db().sku.create({ data: { ownerId: other.id, name: '別の人の品目' } })).id
  othersUnit = (await db().unit.create({ data: { ownerId: other.id } })).id
  shop = (await call('POST', '/deal-methods', { name: '店A' })).body.id
})
afterAll(disconnect)

test('購入を登録すると、個体に原価が付き、同じ配送の取引で送料を分け合う', async () => {
  const first = await call('POST', '/purchases', purchase())
  expect(first.status).toBe(201)
  const [id] = first.body.unitIds
  expect((await call('GET', `/units/${id}`)).body.unit).toMatchObject({ cost: 1200, state: 'held', name: '購入A' })

  const second = await call('POST', '/purchases', purchase({ sharedShippingOrderId: first.body.orderId }))
  expect(second.status).toBe(201)
  expect((await call('GET', `/units/${id}`)).body.unit.cost).toBe(1100)
})

test('販売を登録すると売却益が出て、同じ個体は2度売れない', async () => {
  const { unitIds } = (await call('POST', '/purchases', purchase())).body
  const sold = await call('POST', '/sales', sale(unitIds))
  expect(sold.status).toBe(201)
  const row = (await call('GET', '/sales')).body.sales.find((s: any) => s.orderId === sold.body.orderId)
  expect(row).toMatchObject({ cost: 1200, profit: 1200 })
  expect(await call('POST', '/sales', sale(unitIds))).toMatchObject({ status: 409, body: { code: 'UNIT_NOT_HELD' } })
})

test('同時に2回登録しても、販売は1件だけになる', async () => {
  const { unitIds } = (await call('POST', '/purchases', purchase())).body
  const results = await Promise.all([1, 2, 3].map(() => call('POST', '/sales', sale(unitIds))))
  expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409])
})

test('拒否したときは、途中まで作った配送や取引を残さない', async () => {
  const count = async () => [await db().shipping.count(), await db().order.count(), await db().unit.count()]
  const { unitIds } = (await call('POST', '/purchases', purchase())).body
  const before = await count()
  expect((await call('POST', '/sales', sale(unitIds, { createdAt: '2024-04-01T00:00:00Z' }))).body.code).toBe(
    'UNIT_SOLD_BEFORE_PURCHASE',
  )
  expect((await call('POST', '/sales', sale(unitIds, { dealMethodId: 99999 }))).body.code).toBe(
    'ORDER_DEAL_METHOD_NOT_FOUND',
  )
  expect((await call('POST', '/purchases', purchase({ sharedShippingOrderId: 99999 }))).body.code).toBe(
    'ORDER_SHIPPING_NOT_SHARABLE',
  )
  expect(await count()).toEqual(before)
})

test('ばらした子に原価を割り振り、親は在庫から外れる', async () => {
  const { unitIds } = (await call('POST', '/purchases', purchase())).body
  const children = [
    { purchaseCostDistributionRatio: 1, statusRank: 5 },
    { purchaseCostDistributionRatio: 2 },
  ]
  const split = await call('POST', `/units/${unitIds[0]}/split`, { children })
  expect(split.status).toBe(201)
  expect(split.body.unit.state).toBe('split')
  expect(split.body.children.map((c: any) => c.cost).sort((a: number, b: number) => a - b)).toEqual([400, 800])
  expect((await call('POST', `/units/${unitIds[0]}/split`, { children })).body.code).toBe('UNIT_NOT_HELD')
})

test('購入に個体を足すと、未検品の残りから比率を引き、他の個体の原価は変わらない', async () => {
  const { orderId, unitIds } = (
    await call('POST', '/purchases', purchase({
      units: [
        { purchaseCostDistributionRatio: 0.5 },
        { purchaseCostDistributionRatio: 0.5, kind: 'uninspected' },
      ],
    }))
  ).body
  const costs = async () => (await call('GET', '/units')).body.units
    .filter((u: any) => u.purchaseOrderId === orderId)
    .map((u: any) => u.cost)
    .sort((a: number, b: number) => a - b)
  expect(await costs()).toEqual([600, 600])
  const add = (r: number) => call('POST', `/purchases/${orderId}/units`, { units: [{ purchaseCostDistributionRatio: r }] })
  expect((await add(0.25)).status).toBe(201)
  expect(await costs()).toEqual([300, 300, 600])
  expect((await add(0.4)).body.code).toBe('UNIT_RATIO_EXCEEDS_REMAINDER')
  expect((await call('GET', `/units/${unitIds[0]}`)).body.siblings).toHaveLength(2)
})

test('個体の一部だけを変えると、送らなかった項目は変わらず、null は空にする', async () => {
  const { unitIds } = (await call('POST', '/purchases', purchase({ units: [{ purchaseCostDistributionRatio: 1, statusRank: 3, memo: '控え' }] }))).body
  const { body } = await call('PATCH', `/units/${unitIds[0]}`, { memo: null, canSell: true })
  expect(body.unit).toMatchObject({ statusRank: 3, memo: null, canSell: true })
})

test('取引の送料と金額を直すと、原価に反映する', async () => {
  const { orderId, unitIds } = (await call('POST', '/purchases', purchase({ shippingPrice: null }))).body
  expect((await call('GET', `/units/${unitIds[0]}`)).body.unit.cost).toBeNull()
  const patched = await call('PATCH', `/orders/${orderId}`, { shippingPrice: 50, price: 100.5 })
  expect(patched.body).toMatchObject({ price: 100.5, shippingShare: 50, title: '購入A' })
  expect((await call('GET', `/units/${unitIds[0]}`)).body.unit.cost).toBe(150.5)
})

test('品目を登録・変更でき、分類の重複を拒む', async () => {
  const category = await call('POST', '/categories', { name: '分類A' })
  expect((await call('POST', '/categories', { name: ' 分類a ' })).body.code).toBe('SKU_CATEGORY_DUPLICATED')
  const sku = await call('POST', '/skus', { name: '品目A', categoryId: category.body.id, width: 12.5 })
  expect(sku).toMatchObject({ status: 201, body: { name: '品目A', width: 12.5, maker: null } })
  expect((await call('PATCH', `/skus/${sku.body.id}`, { maker: 'メーカーA' })).body).toMatchObject({
    name: '品目A',
    maker: 'メーカーA',
  })
})

test('別の人の行は、見えず、使えず、変えられない', async () => {
  expect((await call('GET', '/units')).body.units.some((u: any) => u.id === othersUnit)).toBe(false)
  expect((await call('GET', '/skus')).body.skus.some((s: any) => s.id === othersSku)).toBe(false)
  expect((await call('GET', `/units/${othersUnit}`)).status).toBe(404)
  expect((await call('PATCH', `/units/${othersUnit}`, { memo: 'x' })).status).toBe(404)
  expect((await call('PATCH', `/skus/${othersSku}`, { name: 'x' })).status).toBe(404)
  expect((await call('POST', '/sales', sale([othersUnit]))).body.code).toBe('UNIT_NOT_FOUND')
  const units = [{ purchaseCostDistributionRatio: 1, skuId: othersSku }]
  expect((await call('POST', '/purchases', purchase({ units }))).body.code).toBe('SKU_NOT_FOUND')
})

test('気になる商品は、計測用の印だけが違うURLを重複とみなす', async () => {
  const first = await call('POST', '/wishes', { title: '商品A', url: 'https://example.com/a?id=1&utm_source=x' })
  expect(first).toMatchObject({ status: 201, body: { url: 'https://example.com/a?id=1', status: null } })
  expect((await call('POST', '/wishes', { title: '商品A', url: 'https://example.com/a?id=1' })).body.code).toBe(
    'WISH_URL_DUPLICATED',
  )
  const { id } = first.body
  expect((await call('PATCH', `/wishes/${id}`, { status: 'hold', url: 'https://example.com/a?id=1' })).body).toMatchObject(
    { status: 'hold', title: '商品A' },
  )
  expect((await call('PATCH', `/wishes/${id}`, { skuId: othersSku })).body.code).toBe('SKU_NOT_FOUND')
  expect((await call('POST', '/wishes', { title: '危険', url: 'javascript:alert(1)' })).status).toBe(400)
  await call('POST', '/wishes', { title: 'URLなし1' })
  expect((await call('POST', '/wishes', { title: 'URLなし2' })).status).toBe(201)
})
