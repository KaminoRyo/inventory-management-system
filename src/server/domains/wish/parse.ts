import { z } from 'zod'

const text = z.string().trim().min(1)

const fields = {
  title: text,
  // 画面でリンクにするので、http と https だけを受け付ける
  url: z.url({ protocol: /^https?$/ }).max(2000).nullable(),
  skuId: z.int().positive().nullable(),
  status: z.enum(['buy', 'hold', 'reserved', 'skip']).nullable(),
  maker: text.nullable(),
  shop: text.nullable(),
  price: z.int().min(0).max(100_000_000).nullable(),
  releaseMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'YYYY-MM の形で入力する').nullable(),
  memo: text.nullable(),
}

export const createWishSchema = z.strictObject({ ...z.object(fields).partial().shape, title: fields.title })
export const updateWishSchema = z.strictObject(fields).partial()

export type CreateWishInput = z.output<typeof createWishSchema>
export type UpdateWishInput = z.output<typeof updateWishSchema>
