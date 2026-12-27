import type { UnitListItem } from '../../server/domains/unit/logic'
import { searchKey } from './format'

export type UnitTab = 'held' | 'sold' | 'uninspected' | 'all'
export type UnitSort = 'id' | 'name' | 'category' | 'maker' | 'statusRank' | 'cost' | 'purchasedAt'

export type UnitFilter = {
  tab: UnitTab
  query: string
  /** 空文字は「すべて」、none は「空のもの」 */
  category: string
  rank: string
  canSell: boolean
  noSku: boolean
  noCost: boolean
  sort: UnitSort
  descending: boolean
}

export const INITIAL_FILTER: UnitFilter = {
  tab: 'held',
  query: '',
  category: '',
  rank: '',
  canSell: false,
  noSku: false,
  noCost: false,
  sort: 'id',
  descending: true,
}

export const inTab = (u: UnitListItem, tab: UnitTab): boolean => {
  if (tab === 'all') return true
  if (tab === 'uninspected') return u.kind === 'uninspected'
  return u.kind === 'normal' && u.state === tab
}

const matches = (value: string | number | null, wanted: string) =>
  wanted === '' || (wanted === 'none' ? value === null : String(value) === wanted)

export const filterUnits = (units: UnitListItem[], f: UnitFilter): UnitListItem[] => {
  const words = f.query.split(/\s+/).map(searchKey).filter(Boolean)
  const hit = units.filter((u) => {
    if (!inTab(u, f.tab)) return false
    if (!matches(u.category, f.category) || !matches(u.statusRank, f.rank)) return false
    if (f.canSell && !u.canSell) return false
    if (f.noSku && u.skuId !== null) return false
    if (f.noCost && u.cost !== null) return false
    if (words.length === 0) return true
    const text = searchKey(`${u.name ?? ''}\n${u.maker ?? ''}`)
    return words.every((w) => text.includes(w) || String(u.id) === w)
  })
  const sign = f.descending ? -1 : 1
  return hit.sort((a, b) => {
    const x = a[f.sort]
    const y = b[f.sort]
    // 分からないものは、並べ替えの向きによらず最後に置く
    if (x === null || y === null) return x === y ? b.id - a.id : x === null ? 1 : -1
    const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ja')
    return order === 0 ? b.id - a.id : order * sign
  })
}

/** 同じ配送に足す取引の比率。既にある取引の平均にして、取り分が偏らないようにする */
export const sharedShippingRatio = (
  orders: { id: number; shippingId: number | null; shippingFeeDistributionRatio: number | null }[],
  sharedOrderId: number | null,
): number => {
  const shippingId = orders.find((o) => o.id === sharedOrderId)?.shippingId ?? null
  if (shippingId === null) return 1
  const ratios = orders.flatMap((o) => (o.shippingId === shippingId ? (o.shippingFeeDistributionRatio ?? []) : []))
  const average = ratios.reduce((a, b) => a + b, 0) / ratios.length
  return average > 0 ? average : 1
}
