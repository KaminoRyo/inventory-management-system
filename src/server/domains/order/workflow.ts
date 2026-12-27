import { withTransaction } from '../../fw/prisma'
import type { Principal } from '../../fw/principal'
import { err, ok, type Result } from '../../fw/result'
import type { OrderErrorCode } from './errors'
import {
  type DealMethod,
  type Order,
  type OrderItem,
  type OrderList,
  type OrderListItem,
  orderBuildList,
  orderHasDealMethodNamed,
} from './logic'
import type { UpdateOrderInput } from './parse'
import {
  countOrdersByShippingId,
  createDealMethod,
  createOrder,
  createOrderItems,
  createShipping,
  deleteOrder,
  deleteOrderItemsByUnitIds,
  deleteShipping,
  findOrdersByIds,
  listDealMethods,
  listOrderItems,
  listOrders,
  listShippings,
  updateOrder,
  updateShipping,
} from './store'

/** 取引を、送料の取り分と個体を付けて全件返す */
export const loadOrders = async (ownerId: number): Promise<OrderList & { items: OrderItem[] }> => {
  const [orders, shippings, items, dealMethods] = await Promise.all([
    listOrders(ownerId),
    listShippings(ownerId),
    listOrderItems(ownerId),
    listDealMethods(ownerId),
  ])
  return { orders: orderBuildList({ orders, shippings, items, dealMethods }), dealMethods, items }
}

export const listOrdersWorkflow = async ({ ownerId }: Principal): Promise<Result<OrderList, never>> => {
  const { orders, dealMethods } = await loadOrders(ownerId)
  return ok({ orders, dealMethods })
}

const checkDealMethod = async (
  ownerId: number,
  id: number | null | undefined,
): Promise<Result<null, OrderErrorCode>> => {
  if (id === null || id === undefined) return ok(null)
  return (await listDealMethods(ownerId)).some((m) => m.id === id) ? ok(null) : err('ORDER_DEAL_METHOD_NOT_FOUND')
}

export type NewOrder = {
  isPurchase: boolean
  title: string | null
  price: number | null
  fee: number | null
  dealMethodId: number | null
  externalOrderNumber: string | null
  memo: string | null
  createdAt: string | null
  shippingPrice: number | null
  buyerPaysShipping: boolean | null
  /** 同じ配送で届いた取引。指定すると新しい配送を作らず、その取引の配送を分け合う */
  sharedShippingOrderId: number | null
  shippingFeeDistributionRatio: number
}

/** 取引を1件足す。呼び出し側の withTransaction() の中で使う */
export const registerOrder = async (ownerId: number, input: NewOrder): Promise<Result<Order, OrderErrorCode>> => {
  const { isPurchase, shippingPrice, sharedShippingOrderId, ...values } = input
  const method = await checkDealMethod(ownerId, input.dealMethodId)
  if (!method.ok) return method
  let shippingId: number
  if (sharedShippingOrderId === null) {
    shippingId = (await createShipping(ownerId, shippingPrice)).id
  } else {
    const shared = (await findOrdersByIds(ownerId, [sharedShippingOrderId])).get(sharedShippingOrderId)
    if (!shared || shared.isPurchase !== isPurchase || shared.shippingId === null) {
      return err('ORDER_SHIPPING_NOT_SHARABLE')
    }
    shippingId = shared.shippingId
  }
  return ok(await createOrder(ownerId, isPurchase, { ...values, shippingId }))
}

export const linkOrderUnits = (ownerId: number, orderId: number, unitIds: number[]): Promise<void> =>
  createOrderItems(ownerId, orderId, unitIds)

export const unlinkOrderUnits = (ownerId: number, unitIds: number[]): Promise<void> =>
  deleteOrderItemsByUnitIds(ownerId, unitIds)

/** 取引を消す。配送は、ほかに使う取引が無いときだけ消す。呼び出し側の withTransaction() の中で使う */
export const removeOrder = async (ownerId: number, id: number): Promise<Result<null, OrderErrorCode>> => {
  const order = (await findOrdersByIds(ownerId, [id])).get(id)
  if (!order) return err('ORDER_NOT_FOUND')
  await deleteOrder(ownerId, id)
  if (order.shippingId !== null && (await countOrdersByShippingId(ownerId, order.shippingId)) === 0) {
    await deleteShipping(ownerId, order.shippingId)
  }
  return ok(null)
}

export const updateOrderWorkflow = async (
  { ownerId }: Principal,
  id: number,
  input: UpdateOrderInput,
): Promise<Result<OrderListItem, OrderErrorCode>> =>
  withTransaction(async () => {
    const before = (await findOrdersByIds(ownerId, [id])).get(id)
    if (!before) return err('ORDER_NOT_FOUND')
    const method = await checkDealMethod(ownerId, input.dealMethodId)
    if (!method.ok) return method
    const { shippingPrice, ...values } = input
    let shippingId = before.shippingId
    if (shippingPrice !== undefined) {
      if (shippingId === null) shippingId = (await createShipping(ownerId, shippingPrice)).id
      else await updateShipping(ownerId, shippingId, shippingPrice)
    }
    await updateOrder(ownerId, id, { ...values, shippingId })
    const after = (await loadOrders(ownerId)).orders.find((o) => o.id === id)
    return after ? ok(after) : err('ORDER_NOT_FOUND')
  })

export const createDealMethodWorkflow = async (
  { ownerId }: Principal,
  name: string,
): Promise<Result<DealMethod, OrderErrorCode>> => {
  if (orderHasDealMethodNamed(await listDealMethods(ownerId), name)) return err('ORDER_DEAL_METHOD_DUPLICATED')
  return ok(await createDealMethod(ownerId, name))
}
