import { withTransaction } from '../../fw/prisma'
import type { Principal } from '../../fw/principal'
import { err, ok, type Result } from '../../fw/result'
import type { SkuErrorCode } from './errors'
import {
  type Category,
  type ProductPage,
  type ProductPageList,
  type Site,
  type Sku,
  type SkuCatalog,
  skuHasCategoryNamed,
  skuSiteHostOf,
} from './logic'
import type { CreatePageInput, CreateSkuInput, UpdatePageInput, UpdateSiteInput, UpdateSkuInput } from './parse'
import {
  createCategory,
  createPage,
  createSku,
  deletePage,
  findSkusByIds,
  listCategories,
  listPages,
  listSites,
  listSkus,
  saveSiteForHost,
  updatePage,
  updateSite,
  updateSku,
} from './store'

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

export const listPagesWorkflow = async ({ ownerId }: Principal): Promise<Result<ProductPageList, never>> => {
  const [sites, pages] = await Promise.all([listSites(ownerId), listPages(ownerId)])
  return ok({ sites, pages })
}

export const createPageWorkflow = async (
  { ownerId }: Principal,
  skuId: number,
  input: CreatePageInput,
): Promise<Result<ProductPage, SkuErrorCode>> =>
  withTransaction(async () => {
    if (!(await findSkusByIds(ownerId, [skuId])).has(skuId)) return err('SKU_NOT_FOUND')
    const site = await saveSiteForHost(ownerId, skuSiteHostOf(input.url))
    const page = await createPage(ownerId, skuId, site.id, input)
    return page ? ok(page) : err('SKU_PAGE_DUPLICATED')
  })

export const updatePageWorkflow = async (
  { ownerId }: Principal,
  id: number,
  input: UpdatePageInput,
): Promise<Result<ProductPage, SkuErrorCode>> => {
  const page = await updatePage(ownerId, id, input)
  return page ? ok(page) : err('SKU_PAGE_NOT_FOUND')
}

export const deletePageWorkflow = async (
  { ownerId }: Principal,
  id: number,
): Promise<Result<Record<string, never>, SkuErrorCode>> =>
  (await deletePage(ownerId, id)) > 0 ? ok({}) : err('SKU_PAGE_NOT_FOUND')

export const updateSiteWorkflow = async (
  { ownerId }: Principal,
  id: number,
  input: UpdateSiteInput,
): Promise<Result<Site, SkuErrorCode>> => {
  const site = await updateSite(ownerId, id, input)
  return site ? ok(site) : err('SKU_SITE_NOT_FOUND')
}
