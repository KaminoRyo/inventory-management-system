import { z } from 'zod'

const text = z.string().trim().min(1)
const yen = z.int().min(0).max(100_000_000)

export const updateOrderSchema = z
  .strictObject({
    title: text.nullable(),
    // まとめ買いを等分した取引に端数がある
    price: z.number().min(0).max(100_000_000).nullable(),
    fee: yen.nullable(),
    dealMethodId: z.int().positive().nullable(),
    externalOrderNumber: text.nullable(),
    memo: text.nullable(),
    createdAt: z.iso.datetime({ offset: true }).nullable(),
    shippingPrice: yen.nullable(),
    buyerPaysShipping: z.boolean().nullable(),
    shippingFeeDistributionRatio: z.number().min(0).max(1_000_000),
  })
  .partial()

export const createDealMethodSchema = z.strictObject({ name: text })

export type UpdateOrderInput = z.output<typeof updateOrderSchema>
