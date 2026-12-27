import type { Principal } from '../../fw/principal'
import { err, ok, type Result } from '../../fw/result'
import type { SkuErrorCode } from './errors'
import { type Category, type Sku, type SkuCatalog, skuHasCategoryNamed } from './logic'
import type { CreateSkuInput, UpdateSkuInput } from './parse'
import { createCategory, createSku, findSkusByIds, listCategories, listSkus, updateSku } from './store'

export const listSkuCatalogWorkflow = async ({ ownerId }: Principal): Promise<Result<SkuCatalog, never>> => {
  const [skus, categories] = await Promise.all([listSkus(ownerId), listCategories(ownerId)])
  return ok({ skus, categories })
}

const checkCategory = async (
  ownerId: number,
  categoryId: number | null | undefined,
): Promise<Result<null, SkuErrorCode>> => {
  if (categoryId === null || categoryId === undefined) return ok(null)
  const categories = await listCategories(ownerId)
  return categories.some((c) => c.id === categoryId) ? ok(null) : err('SKU_CATEGORY_NOT_FOUND')
}

export const createSkuWorkflow = async (
  { ownerId }: Principal,
  input: CreateSkuInput,
): Promise<Result<Sku, SkuErrorCode>> => {
  const category = await checkCategory(ownerId, input.categoryId)
  if (!category.ok) return category
  return ok(await createSku(ownerId, input))
}

export const updateSkuWorkflow = async (
  { ownerId }: Principal,
  id: number,
  input: UpdateSkuInput,
): Promise<Result<Sku, SkuErrorCode>> => {
  if (!(await findSkusByIds(ownerId, [id])).has(id)) return err('SKU_NOT_FOUND')
  const category = await checkCategory(ownerId, input.categoryId)
  if (!category.ok) return category
  return ok(await updateSku(ownerId, id, input))
}

export const createCategoryWorkflow = async (
  { ownerId }: Principal,
  name: string,
): Promise<Result<Category, SkuErrorCode>> => {
  if (skuHasCategoryNamed(await listCategories(ownerId), name)) return err('SKU_CATEGORY_DUPLICATED')
  return ok(await createCategory(ownerId, name))
}
