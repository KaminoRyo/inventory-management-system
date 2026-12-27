import { z } from 'zod'

const text = z.string().trim().min(1)
const id = z.int().positive().max(2_147_483_647)
const yen = z.int().min(0).max(100_000_000)
const ratio = z.number().min(0).max(1_000_000)
const at = z.iso.datetime({ offset: true })

const fields = {
  skuId: id.nullable(),
  kind: z.enum(['normal', 'uninspected', 'unmanaged']),
  statusRank: z.int().min(1).max(5).nullable(),
  statusComment: text.nullable(),
  canSell: z.boolean().nullable(),
  isLabeled: z.boolean().nullable(),
  memo: text.nullable(),
}

export const updateUnitSchema = z
  .strictObject({ ...fields, purchaseCostDistributionRatio: ratio.nullable() })
  .partial()

const newUnit = z.strictObject({
  ...z.object(fields).partial().shape,
  purchaseCostDistributionRatio: ratio.positive(),
})
const newUnits = z.array(newUnit).min(1).max(200)

export const splitUnitSchema = z.strictObject({ children: newUnits.min(2) })
export const addUnitsSchema = z.strictObject({ units: newUnits })

const trade = {
  title: text,
  dealMethodId: id,
  externalOrderNumber: text.nullable(),
  memo: text.nullable(),
  shippingPrice: yen.nullable(),
  sharedShippingOrderId: id.nullable(),
  shippingFeeDistributionRatio: ratio.positive().default(1),
}

export const registerPurchaseSchema = z.strictObject({
  ...trade,
  price: z.number().min(0).max(100_000_000).nullable(),
  createdAt: at.nullable(),
  units: newUnits,
})

export const registerSaleSchema = z.strictObject({
  ...trade,
  price: yen,
  fee: yen.nullable(),
  buyerPaysShipping: z.boolean(),
  createdAt: at,
  unitIds: z
    .array(id)
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, '同じ個体が2回入っている'),
})

export type UpdateUnitInput = z.output<typeof updateUnitSchema>
export type NewUnitInput = z.output<typeof newUnit>
export type RegisterPurchaseInput = z.output<typeof registerPurchaseSchema>
export type RegisterSaleInput = z.output<typeof registerSaleSchema>
