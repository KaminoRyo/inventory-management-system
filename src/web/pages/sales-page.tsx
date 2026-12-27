import { useState } from 'react'
import type { UnitSale } from '../../server/domains/unit/logic'
import { useApi } from '../lib/api'
import { day, yen } from '../lib/format'
import { summarizeSales } from '../lib/sales-summary'
import { Loading, useVisible } from '../parts/common'

const Money = ({ value }: { value: number | null }) => (
  <td className={value !== null && value < 0 ? 'number loss' : 'number'}>{yen(value)}</td>
)

export const SalesPage = () => {
  const { data, error } = useApi<{ sales: UnitSale[] }>('/sales')
  const [year, setYear] = useState('')
  const all = [...(data?.sales ?? [])].sort((a, b) => (b.soldAt ?? '').localeCompare(a.soldAt ?? ''))
  const rows = year === '' ? all : all.filter((s) => day(s.soldAt).slice(0, 4) === year)
  const { visible, more } = useVisible(rows, year)
  if (!data) return <Loading error={error} />
  const years = summarizeSales(all, 4)
  return (
    <div className="page">
      <h2>売却益</h2>
      <p className="muted">売却益 ＝ 売れた金額 − 手数料 − 売り手が負担した送料 − 原価。送料に「買い手」と付いた販売は、買い手が別に払ったので引いていません。どれかが不明な販売は、売却益の合計に入れていません。</p>
      <table className="compact">
        <thead>
          <tr>
            <th>{year === '' ? '年' : '月'}</th>
            <th>件数</th>
            <th>売れた金額</th>
            <th>売却益</th>
            <th>売却益が不明</th>
          </tr>
        </thead>
        <tbody>
          {(year === '' ? years : summarizeSales(rows, 7)).map((g) => (
            <tr key={g.period}>
              <td>{g.period}</td>
              <td className="number">{g.count}</td>
              <Money value={g.price} />
              <Money value={g.profit} />
              <td className="number">{g.unknown === 0 ? '―' : `${g.unknown}件`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="toolbar">
        <select aria-label="年" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">すべての年</option>
          {years.map((g) => (
            <option key={g.period}>{g.period}</option>
          ))}
        </select>
        <span className="muted">{rows.length}件</span>
      </div>
      <table>
        <thead>
          <tr>
            {['販売日', '取引', '取引方法', '売れた金額', '手数料', '送料', '原価', '売却益'].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((s) => (
            <tr key={s.orderId}>
              <td className="number">{day(s.soldAt)}</td>
              <td className="name">
                <a href={`#/orders/${s.orderId}`}>{s.title ?? 'タイトルなし'}</a>
              </td>
              <td>{s.dealMethod ?? '―'}</td>
              <Money value={s.price} />
              <Money value={s.fee} />
              <td className="number">
                {yen(s.shippingShare)}
                {s.buyerPaysShipping && <small> 買い手</small>}
                {s.buyerPaysShipping === null && <small> 負担者不明</small>}
              </td>
              <Money value={s.cost} />
              <Money value={s.profit} />
            </tr>
          ))}
        </tbody>
      </table>
      {more}
    </div>
  )
}
