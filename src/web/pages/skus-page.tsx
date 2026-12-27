import { useMemo, useState } from 'react'
import type { SkuCatalog } from '../../server/domains/sku/logic'
import type { UnitListItem } from '../../server/domains/unit/logic'
import { useApi } from '../lib/api'
import { searchKey } from '../lib/format'
import { Loading, useVisible } from '../parts/common'
import { SkuForm } from '../parts/sku-form'
import { UnitLinks } from './unit-detail'

/** openId: 開いている品目。new は新しい品目の登録 */
export const SkusPage = ({ openId }: { openId: number | 'new' | null }) => {
  const { data, error } = useApi<SkuCatalog>('/skus')
  const units = useApi<{ units: UnitListItem[] }>('/units').data?.units
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [noMaker, setNoMaker] = useState(false)
  const rows = useMemo(() => {
    const words = query.split(/\s+/).map(searchKey).filter(Boolean)
    return (data?.skus ?? []).filter((s) => {
      if (category !== '' && String(s.categoryId ?? 'none') !== category) return false
      if (noMaker && s.maker !== null) return false
      const text = searchKey(`${s.name}\n${s.maker ?? ''}\n${s.jan ?? ''}`)
      return words.every((w) => text.includes(w) || String(s.id) === w)
    })
  }, [data, query, category, noMaker])
  const held = useMemo(() => {
    const counts = new Map<number, number>()
    for (const u of units ?? []) {
      if (u.skuId !== null && u.kind === 'normal' && u.state === 'held') {
        counts.set(u.skuId, (counts.get(u.skuId) ?? 0) + 1)
      }
    }
    return counts
  }, [units])
  const { visible, more } = useVisible(rows, `${category}/${noMaker}/${query}`)
  if (!data) return <Loading error={error} />
  const names = new Map(data.categories.map((c) => [c.id, c.name]))
  const open = data.skus.find((s) => s.id === openId)
  return (
    <div className={openId === null ? 'page' : 'page with-panel'}>
      <section className="list">
        <div className="toolbar">
          <input
            type="search"
            aria-label="品目を探す"
            placeholder="名前・メーカー・JAN・IDで検索"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label="分類" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">分類: すべて</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value="none">分類が空</option>
          </select>
          <label className="check">
            <input type="checkbox" checked={noMaker} onChange={(e) => setNoMaker(e.target.checked)} />
            メーカー不明だけ
          </label>
          <a className="button" href="#/skus/new">
            品目を登録
          </a>
        </div>
        <p className="muted">{rows.length.toLocaleString()}件</p>
        <table>
          <thead>
            <tr>
              {['ID', '名前', 'メーカー', '分類', '手元の数'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((s) => (
              <tr key={s.id} className={s.id === openId ? 'open' : ''}>
                <td className="number">{s.id}</td>
                <td className="name">
                  <a href={`#/skus/${s.id}`}>{s.name}</a>
                </td>
                <td>{s.maker ?? '―'}</td>
                <td>{names.get(s.categoryId ?? 0) ?? '―'}</td>
                <td className="number">{units ? (held.get(s.id) ?? 0) : '…'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {more}
      </section>
      {openId !== null && (
        <aside className="panel">
          <a className="close" href="#/skus">
            閉じる
          </a>
          {openId === 'new' ? (
            <>
              <h2>品目を登録</h2>
              <SkuForm onSaved={(s) => (window.location.hash = `#/skus/${s.id}`)} />
            </>
          ) : open ? (
            <>
              <h2>品目 {open.id}</h2>
              <SkuForm key={open.id} sku={open} />
              <h3>この品目の個体</h3>
              <UnitLinks units={units?.filter((u) => u.skuId === open.id) ?? []} />
            </>
          ) : (
            <p role="alert">品目が見つかりません</p>
          )}
        </aside>
      )}
    </div>
  )
}
