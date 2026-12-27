import { z } from 'zod'

const text = z.string().trim().min(1)
const size = z.number().positive().max(100_000)

const fields = {
  name: text,
  categoryId: z.int().positive().nullable(),
  maker: text.nullable(),
  jan: z.string().regex(/^(\d{8}|\d{13})$/, 'JANは8桁か13桁の数字').nullable(),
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
