import { omitUndefined } from '../../fw/omit-undefined'
import { db } from '../../fw/prisma'
import type { Category, Sku } from './logic'
import type { CreateSkuInput, UpdateSkuInput } from './parse'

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
