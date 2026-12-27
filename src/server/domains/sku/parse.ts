import { z } from 'zod'
import { skuHasValidJan, skuNormalizeJan } from './logic'

const text = z.string().trim().min(1)
const size = z.number().positive().max(100_000)

const fields = {
  name: text,
  categoryId: z.int().positive().nullable(),
  maker: text.nullable(),
  jan: z
    .string()
    .transform(skuNormalizeJan)
    .refine(skuHasValidJan, '桁数か数字が違います（8桁か13桁。末尾は検査用の数字）')
    .nullable(),
  width: size.nullable(),
  depth: size.nullable(),
  height: size.nullable(),
  weight: size.nullable(),
}

export const createSkuSchema = z.strictObject({
  ...z.object(fields).partial().shape,
  name: fields.name,
})
export const updateSkuSchema = z.strictObject(fields).partial()
export const createCategorySchema = z.strictObject({ name: text })

export type CreateSkuInput = z.output<typeof createSkuSchema>
export type UpdateSkuInput = z.output<typeof updateSkuSchema>
