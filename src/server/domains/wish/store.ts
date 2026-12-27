import { omitUndefined } from '../../fw/omit-undefined'
import { db } from '../../fw/prisma'
import type { Wish } from './logic'
import type { CreateWishInput, UpdateWishInput } from './parse'

const select = {
  id: true,
  skuId: true,
  status: true,
  title: true,
  maker: true,
  shop: true,
  url: true,
  price: true,
  releaseMonth: true,
  memo: true,
  addedAt: true,
} as const

const toWish = (r: Omit<Wish, 'addedAt'> & { addedAt: Date }): Wish => ({ ...r, addedAt: r.addedAt.toISOString() })

export const listWishes = async (ownerId: number): Promise<Wish[]> =>
  (await db().wish.findMany({ where: { ownerId }, select, orderBy: [{ addedAt: 'desc' }, { id: 'desc' }] })).map(
    toWish,
  )

export const findWishById = async (ownerId: number, id: number): Promise<Wish | null> => {
  const row = await db().wish.findUnique({ where: { ownerId_id: { ownerId, id } }, select })
  return row && toWish(row)
}

export const findWishByUrl = async (ownerId: number, url: string): Promise<Wish | null> => {
  const row = await db().wish.findUnique({ where: { ownerId_url: { ownerId, url } }, select })
  return row && toWish(row)
}

export const createWish = async (ownerId: number, input: CreateWishInput): Promise<Wish> =>
  toWish(await db().wish.create({ data: { ...omitUndefined(input), title: input.title, ownerId }, select }))

export const updateWish = async (ownerId: number, id: number, input: UpdateWishInput): Promise<Wish> =>
  toWish(await db().wish.update({ where: { ownerId_id: { ownerId, id } }, data: omitUndefined(input), select }))
