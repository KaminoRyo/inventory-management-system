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
  buyerPaysShipping: false,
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

test('JANの区切りをならして保存し、検査用の数字が合わなければ拒む', async () => {
  const sku = await call('POST', '/skus', { name: '品目J', jan: '４９０-１２３４-５６７８９４' })
  expect(sku).toMatchObject({ status: 201, body: { jan: '4901234567894' } })
  const wrong = await call('PATCH', `/skus/${sku.body.id}`, { jan: '4901234567895' })
  expect(wrong).toMatchObject({ status: 400, body: { errors: [{ path: 'jan' }] } })
  expect((await call('PATCH', `/skus/${sku.body.id}`, { jan: null })).body.jan).toBeNull()
})

test('品目にページを足すと、サイトの行を作るか、あるものを使う', async () => {
  const [a, b] = [
    (await call('POST', '/skus', { name: '品目P1' })).body.id,
    (await call('POST', '/skus', { name: '品目P2' })).body.id,
  ]
  const add = (sku: number, url: string, over: object = {}) => call('POST', `/skus/${sku}/pages`, { url, ...over })
  const first = await add(a, 'https://www.shop.example/item/1?utm_source=x#top', { isOfficial: true })
  expect(first).toMatchObject({ status: 201, body: { url: 'https://www.shop.example/item/1', isOfficial: true, memo: null } })
  expect((await add(a, 'https://www.shop.example/item/1')).body.code).toBe('SKU_PAGE_DUPLICATED')
  // 1つのページに2つの品目が載っていてもよい
  const second = await add(b, 'https://shop.example/item/1')
  expect(second.body.siteId).toBe(first.body.siteId)
  expect((await add(a, 'javascript:alert(1)')).body.errors[0].path).toBe('url')
  expect((await add(99999, 'https://shop.example/')).body.code).toBe('SKU_NOT_FOUND')

  const site = await call('PATCH', `/sites/${first.body.siteId}`, { name: '店P', isShop: true })
  expect(site.body).toMatchObject({ name: '店P', host: 'shop.example', isShop: true })
  const patched = await call('PATCH', `/product-pages/${first.body.id}`, { memo: '控え' })
  expect(patched.body).toMatchObject({ isOfficial: true, memo: '控え' })
  // 何も変えずに保存しても、失敗しない
  expect((await call('PATCH', `/product-pages/${first.body.id}`, {})).body).toEqual(patched.body)
  expect((await call('PATCH', `/sites/${first.body.siteId}`, {})).body).toEqual(site.body)
  expect((await call('DELETE', `/product-pages/${second.body.id}`, {})).status).toBe(200)
  const list = (await call('GET', '/product-pages')).body
  expect(list.sites).toHaveLength(1)
  expect(list.pages.map((p: any) => p.id)).toEqual([first.body.id])
})

test('同じページを同時に足しても、1行だけになる', async () => {
  const sku = (await call('POST', '/skus', { name: '品目P3' })).body.id
  const url = 'https://race.example/1'
  const results = await Promise.all([1, 2, 3].map(() => call('POST', `/skus/${sku}/pages`, { url })))
  expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409])
})

test('別の人のページとサイトは、見えず、変えられない', async () => {
  const ownerId = (await db().sku.findUniqueOrThrow({ where: { id: othersSku } })).ownerId
  const site = await db().site.create({ data: { ownerId, name: '別の店', host: 'others.example' } })
  const page = await db().productPage.create({ data: { ownerId, skuId: othersSku, siteId: site.id, url: 'https://others.example/' } })
  const list = (await call('GET', '/product-pages')).body
  expect([...list.sites, ...list.pages].some((x: any) => JSON.stringify(x).includes('others.example'))).toBe(false)
  expect((await call('PATCH', `/sites/${site.id}`, { name: 'x' })).body.code).toBe('SKU_SITE_NOT_FOUND')
  expect((await call('PATCH', `/product-pages/${page.id}`, { memo: 'x' })).body.code).toBe('SKU_PAGE_NOT_FOUND')
  expect((await call('DELETE', `/product-pages/${page.id}`, {})).body.code).toBe('SKU_PAGE_NOT_FOUND')
  expect((await call('POST', `/skus/${othersSku}/pages`, { url: 'https://a.example/' })).body.code).toBe('SKU_NOT_FOUND')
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

const counts = async () => [
  await db().shipping.count(),
  await db().order.count(),
  await db().orderItem.count(),
  await db().unit.count(),
]

test('販売を取り消すと、個体が手元に戻り、また売れる', async () => {
  const { unitIds, orderId } = (await call('POST', '/purchases', purchase())).body
  const before = await counts()
  const sold = (await call('POST', '/sales', sale(unitIds))).body.orderId
  expect((await call('DELETE', `/purchases/${orderId}`, {})).body.code).toBe('UNIT_IN_USE')
  expect((await call('DELETE', `/sales/${orderId}`, {})).body.code).toBe('UNIT_ORDER_NOT_SALE')
  expect((await call('DELETE', `/sales/${sold}`, {})).status).toBe(200)
  expect(await counts()).toEqual(before)
  expect((await call('GET', `/units/${unitIds[0]}`)).body.unit).toMatchObject({ state: 'held', cost: 1200 })
  expect((await call('POST', '/sales', sale(unitIds))).status).toBe(201)
})

test('購入を取り消すと個体も消え、分け合っていた配送だけが残る', async () => {
  const before = await counts()
  const first = (await call('POST', '/purchases', purchase())).body
  const second = (await call('POST', '/purchases', purchase({ sharedShippingOrderId: first.orderId }))).body
  expect((await call('DELETE', `/purchases/${first.orderId}`, {})).status).toBe(200)
  expect((await call('GET', `/units/${first.unitIds[0]}`)).status).toBe(404)
  expect((await call('GET', `/units/${second.unitIds[0]}`)).body.unit.cost).toBe(1200)
  expect((await call('DELETE', `/purchases/${second.orderId}`, {})).status).toBe(200)
  expect(await counts()).toEqual(before)
})

test('ばらしは、子を売ると取り消せず、販売を取り消せば取り消せる', async () => {
  const { unitIds, orderId } = (await call('POST', '/purchases', purchase())).body
  const [id] = unitIds
  expect((await call('DELETE', `/units/${id}/split`, {})).body.code).toBe('UNIT_NOT_SPLIT')
  const before = await counts()
  const children = [{ purchaseCostDistributionRatio: 1 }, { purchaseCostDistributionRatio: 1 }]
  const child = (await call('POST', `/units/${id}/split`, { children })).body.children[0].id
  const sold = (await call('POST', '/sales', sale([child]))).body.orderId
  expect((await call('DELETE', `/units/${id}/split`, {})).body.code).toBe('UNIT_IN_USE')
  expect((await call('DELETE', `/purchases/${orderId}`, {})).body.code).toBe('UNIT_IN_USE')
  expect((await call('DELETE', `/units/${child}`, {})).body.code).toBe('UNIT_NOT_IN_PURCHASE')
  await call('DELETE', `/sales/${sold}`, {})
  expect((await call('DELETE', `/units/${id}/split`, {})).body).toMatchObject({ unit: { state: 'held' }, children: [] })
  expect(await counts()).toEqual(before)
})

test('足した個体を消すと、比率が未検品の残りに戻る。最後の1つは消せない', async () => {
  const units = [{ purchaseCostDistributionRatio: 0.5 }, { purchaseCostDistributionRatio: 0.5, kind: 'uninspected' }]
  const { orderId, unitIds } = (await call('POST', '/purchases', purchase({ units }))).body
  const added = (await call('POST', `/purchases/${orderId}/units`, { units: [{ purchaseCostDistributionRatio: 0.2 }] })).body
  const ratio = async () =>
    (await call('GET', `/units/${unitIds[1]}`)).body.unit.purchaseCostDistributionRatio
  expect(await ratio()).toBe(0.3)
  expect((await call('DELETE', `/units/${added.unitIds[0]}`, {})).status).toBe(200)
  expect(await ratio()).toBe(0.5)
  expect((await call('DELETE', `/units/${unitIds[0]}`, {})).status).toBe(200)
  expect(await ratio()).toBe(1)
  expect((await call('DELETE', `/units/${unitIds[1]}`, {})).body.code).toBe('UNIT_LAST_IN_PURCHASE')
})

test('送料の負担者で売却益が変わり、別の人の取引は取り消せない', async () => {
  const { unitIds } = (await call('POST', '/purchases', purchase())).body
  const { orderId } = (await call('POST', '/sales', sale(unitIds, { buyerPaysShipping: true }))).body
  const profit = async () => (await call('GET', '/sales')).body.sales.find((s: any) => s.orderId === orderId).profit
  expect(await profit()).toBe(1500)
  await call('PATCH', `/orders/${orderId}`, { buyerPaysShipping: false })
  expect(await profit()).toBe(1200)
  await call('PATCH', `/orders/${orderId}`, { buyerPaysShipping: null })
  expect(await profit()).toBeNull()
  const others = await db().unit.findUniqueOrThrow({ where: { id: othersUnit } })
  const theirs = await db().order.create({ data: { ownerId: others.ownerId, isPurchase: false } })
  expect((await call('DELETE', `/sales/${theirs.id}`, {})).body.code).toBe('ORDER_NOT_FOUND')
  expect((await call('DELETE', `/units/${othersUnit}`, {})).status).toBe(404)
})
