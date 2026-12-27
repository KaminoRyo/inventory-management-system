import type { UnitSale } from '../../server/domains/unit/logic'
import { day } from './format'

export type SalesPeriod = { period: string; count: number; price: number; profit: number; unknown: number }

/** 日付の先頭の文字数でまとめる（4なら年、7なら月）。新しい順 */
export const summarizeSales = (sales: UnitSale[], length: 4 | 7): SalesPeriod[] => {
  const groups = new Map<string, SalesPeriod>()
  for (const s of sales) {
    const period = day(s.soldAt).slice(0, length)
    const g = groups.get(period) ?? { period, count: 0, price: 0, profit: 0, unknown: 0 }
    g.count++
    g.price += s.price ?? 0
    if (s.profit === null) g.unknown++
    else g.profit += s.profit
    groups.set(period, g)
  }
  return [...groups.values()].sort((a, b) => b.period.localeCompare(a.period))
}
