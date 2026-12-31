import { omitUndefined } from '../../fw/omit-undefined'
import { db } from '../../fw/prisma'
import type { Category, ProductPage, Site, Sku } from './logic'
import type { CreatePageInput, CreateSkuInput, UpdatePageInput, UpdateSiteInput, UpdateSkuInput } from './parse'

const select = {
  id: true,
  categoryId: true,
  name: true,
  maker: true,
  jan: true,
  width: true,
  depth: true,
  height: true,
  weight: true,
} as const

type Numeric = { toNumber(): number } | null
type Row = Omit<Sku, 'width' | 'depth' | 'height' | 'weight'> &
  Record<'width' | 'depth' | 'height' | 'weight', Numeric>

const toSku = (r: Row): Sku => ({
  ...r,
  width: r.width?.toNumber() ?? null,
  depth: r.depth?.toNumber() ?? null,
  height: r.height?.toNumber() ?? null,
  weight: r.weight?.toNumber() ?? null,
})

export const listSkus = async (ownerId: number): Promise<Sku[]> =>
  (await db().sku.findMany({ where: { ownerId }, select, orderBy: { id: 'desc' } })).map(toSku)

export const findSkusByIds = async (ownerId: number, ids: number[]): Promise<Map<number, Sku>> => {
  if (ids.length === 0) return new Map()
  const rows = await db().sku.findMany({ where: { ownerId, id: { in: ids } }, select })
  return new Map(rows.map((r) => [r.id, toSku(r)]))
}

export const createSku = async (ownerId: number, input: CreateSkuInput): Promise<Sku> =>
  toSku(await db().sku.create({ data: { ...omitUndefined(input), name: input.name, ownerId }, select }))

export const updateSku = async (ownerId: number, id: number, input: UpdateSkuInput): Promise<Sku> =>
  toSku(await db().sku.update({ where: { ownerId_id: { ownerId, id } }, data: omitUndefined(input), select }))

export const listCategories = async (ownerId: number): Promise<Category[]> =>
  db().category.findMany({ where: { ownerId }, select: { id: true, name: true }, orderBy: { id: 'asc' } })

export const createCategory = async (ownerId: number, name: string): Promise<Category> =>
  db().category.create({ data: { ownerId, name }, select: { id: true, name: true } })

const siteSelect = { id: true, name: true, host: true, isShop: true } as const
const pageSelect = { id: true, skuId: true, siteId: true, url: true, isOfficial: true, memo: true } as const

export const listSites = async (ownerId: number): Promise<Site[]> =>
  db().site.findMany({ where: { ownerId }, select: siteSelect, orderBy: { id: 'asc' } })

/** そのホストのサイトを返す。無ければ、ホスト名を仮の名前にして作る */
export const saveSiteForHost = async (ownerId: number, host: string): Promise<Site> => {
  // 同時に作られても失敗しないよう、重複は無視して入れてから読む
  await db().site.createMany({ data: [{ ownerId, host, name: host }], skipDuplicates: true })
  return db().site.findUniqueOrThrow({ where: { ownerId_host: { ownerId, host } }, select: siteSelect })
}

/** 無ければ null */
export const updateSite = async (ownerId: number, id: number, input: UpdateSiteInput): Promise<Site | null> =>
  (await db().site.updateManyAndReturn({ where: { ownerId, id }, data: omitUndefined(input), select: siteSelect }))[0] ??
  null

export const listPages = async (ownerId: number): Promise<ProductPage[]> =>
  db().productPage.findMany({ where: { ownerId }, select: pageSelect, orderBy: { id: 'asc' } })

/** 同じ品目に同じURLがあれば、作らずに null */
export const createPage = async (
  ownerId: number,
  skuId: number,
  siteId: number,
  input: CreatePageInput,
): Promise<ProductPage | null> => {
  const [page] = await db().productPage.createManyAndReturn({
    data: [{ ...omitUndefined(input), url: input.url, ownerId, skuId, siteId }],
    skipDuplicates: true,
    select: pageSelect,
  })
  return page ?? null
}

/** 無ければ null */
export const updatePage = async (ownerId: number, id: number, input: UpdatePageInput): Promise<ProductPage | null> =>
  (
    await db().productPage.updateManyAndReturn({ where: { ownerId, id }, data: omitUndefined(input), select: pageSelect })
  )[0] ?? null

/** 消した行の数 */
export const deletePage = async (ownerId: number, id: number): Promise<number> =>
  (await db().productPage.deleteMany({ where: { ownerId, id } })).count
