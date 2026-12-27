import type { Principal } from '../../fw/principal'
import { err, ok, type Result } from '../../fw/result'
import type { SkuErrorCode } from '../sku/errors'
import { findSkusByIds } from '../sku/store'
import type { WishErrorCode } from './errors'
import { type Wish, wishCleanUrl } from './logic'
import type { CreateWishInput, UpdateWishInput } from './parse'
import { createWish, findWishById, findWishByUrl, listWishes, updateWish } from './store'

type WriteErrorCode = WishErrorCode | SkuErrorCode

export const listWishesWorkflow = async ({ ownerId }: Principal): Promise<Result<{ wishes: Wish[] }, never>> =>
  ok({ wishes: await listWishes(ownerId) })

/** URLを整え、同じURLの別の行と、品目の有無を確かめる */
const prepare = async <T extends UpdateWishInput>(
  ownerId: number,
  id: number | null,
  input: T,
): Promise<Result<T, WriteErrorCode>> => {
  if (input.skuId && !(await findSkusByIds(ownerId, [input.skuId])).has(input.skuId)) return err('SKU_NOT_FOUND')
  if (!input.url) return ok(input)
  const url = wishCleanUrl(input.url)
  const same = await findWishByUrl(ownerId, url)
  return same && same.id !== id ? err('WISH_URL_DUPLICATED') : ok({ ...input, url })
}

export const createWishWorkflow = async (
  { ownerId }: Principal,
  input: CreateWishInput,
): Promise<Result<Wish, WriteErrorCode>> => {
  const prepared = await prepare(ownerId, null, input)
  return prepared.ok ? ok(await createWish(ownerId, prepared.value)) : prepared
}

export const updateWishWorkflow = async (
  { ownerId }: Principal,
  id: number,
  input: UpdateWishInput,
): Promise<Result<Wish, WriteErrorCode>> => {
  if (!(await findWishById(ownerId, id))) return err('WISH_NOT_FOUND')
  const prepared = await prepare(ownerId, id, input)
  return prepared.ok ? ok(await updateWish(ownerId, id, prepared.value)) : prepared
}
