import { omitUndefined } from '../../fw/omit-undefined'
import { db } from '../../fw/prisma'
import type { DealMethod, Order, OrderItem, Shipping } from './logic'

const select = {
  id: true,
  isPurchase: true,
  shippingId: true,
  dealMethodId: true,
  title: true,
  price: true,
  fee: true,
  buyerPaysShipping: true,
  shippingFeeDistributionRatio: true,
  externalOrderNumber: true,
  memo: true,
  createdAt: true,
} as const

type Numeric = { toNumber(): number } | null
type Row = Omit<Order, 'price' | 'shippingFeeDistributionRatio' | 'createdAt'> & {
  price: Numeric
  shippingFeeDistributionRatio: Numeric
  createdAt: Date | null
}

const toOrder = (r: Row): Order => ({
  ...r,
  price: r.price?.toNumber() ?? null,
  shippingFeeDistributionRatio: r.shippingFeeDistributionRatio?.toNumber() ?? null,
  createdAt: r.createdAt?.toISOString() ?? null,
})

export type OrderValues = Partial<{ [K in keyof Omit<Order, 'id' | 'isPurchase'>]: Order[K] | undefined }>

export const listOrders = async (ownerId: number): Promise<Order[]> =>
  (await db().order.findMany({ where: { ownerId }, select, orderBy: { id: 'desc' } })).map(toOrder)

export const findOrdersByIds = async (ownerId: number, ids: number[]): Promise<Map<number, Order>> => {
  const rows = await db().order.findMany({ where: { ownerId, id: { in: ids } }, select })
  return new Map(rows.map((r) => [r.id, toOrder(r)]))
}

export const createOrder = async (
  ownerId: number,
  isPurchase: boolean,
  values: OrderValues,
): Promise<Order> =>
  toOrder(await db().order.create({ data: { ...omitUndefined(values), ownerId, isPurchase }, select }))

export const updateOrder = async (ownerId: number, id: number, values: OrderValues): Promise<Order> =>
  toOrder(await db().order.update({ where: { ownerId_id: { ownerId, id } }, data: omitUndefined(values), select }))

export const listOrderItems = async (ownerId: number): Promise<OrderItem[]> =>
  db().orderItem.findMany({
    where: { ownerId },
    select: { orderId: true, unitId: true },
    orderBy: { id: 'asc' },
  })

export const createOrderItems = async (ownerId: number, orderId: number, unitIds: number[]): Promise<void> => {
  await db().orderItem.createMany({ data: unitIds.map((unitId) => ({ ownerId, orderId, unitId })) })
}

export const deleteOrderItemsByUnitIds = async (ownerId: number, unitIds: number[]): Promise<void> => {
  await db().orderItem.deleteMany({ where: { ownerId, unitId: { in: unitIds } } })
}

/** 取引と、個体との対応を消す */
export const deleteOrder = async (ownerId: number, id: number): Promise<void> => {
  await db().orderItem.deleteMany({ where: { ownerId, orderId: id } })
  await db().order.delete({ where: { ownerId_id: { ownerId, id } } })
}

export const countOrdersByShippingId = async (ownerId: number, shippingId: number): Promise<number> =>
  db().order.count({ where: { ownerId, shippingId } })

export const deleteShipping = async (ownerId: number, id: number): Promise<void> => {
  await db().shipping.delete({ where: { ownerId_id: { ownerId, id } } })
}

export const listShippings = async (ownerId: number): Promise<Shipping[]> =>
  db().shipping.findMany({ where: { ownerId }, select: { id: true, price: true } })

export const createShipping = async (ownerId: number, price: number | null): Promise<Shipping> =>
  db().shipping.create({ data: { ownerId, price }, select: { id: true, price: true } })

export const updateShipping = async (ownerId: number, id: number, price: number | null): Promise<void> => {
  await db().shipping.update({ where: { ownerId_id: { ownerId, id } }, data: { price } })
}

export const listDealMethods = async (ownerId: number): Promise<DealMethod[]> =>
  db().dealMethod.findMany({ where: { ownerId }, select: { id: true, name: true }, orderBy: { id: 'asc' } })

export const createDealMethod = async (ownerId: number, name: string): Promise<DealMethod> =>
  db().dealMethod.create({ data: { ownerId, name }, select: { id: true, name: true } })
