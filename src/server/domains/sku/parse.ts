import { z } from 'zod'
import { skuHasValidJan, skuNormalizeJan, skuNormalizePageUrl } from './logic'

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

const pageFields = { isOfficial: z.boolean().nullable(), memo: text.nullable() }
export const createPageSchema = z.strictObject({
  ...z.object(pageFields).partial().shape,
  url: z
    .string()
    .max(2000)
    .transform((value, ctx) => {
      const url = skuNormalizePageUrl(value)
      if (url !== null) return url
      ctx.addIssue({ code: 'custom', message: 'http か https で始まるURLを入れてください' })
      return z.NEVER
    }),
})
export const updatePageSchema = z.strictObject(pageFields).partial()
export const updateSiteSchema = z.strictObject({ name: text, isShop: z.boolean().nullable() }).partial()

export type CreatePageInput = z.output<typeof createPageSchema>
export type UpdatePageInput = z.output<typeof updatePageSchema>
export type UpdateSiteInput = z.output<typeof updateSiteSchema>
export type CreateSkuInput = z.output<typeof createSkuSchema>
export type UpdateSkuInput = z.output<typeof updateSkuSchema>
