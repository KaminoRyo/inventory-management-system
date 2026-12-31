import { useMemo, useState } from 'react'
import type { ProductPageList, SkuCatalog } from '../../server/domains/sku/logic'
import type { UnitListItem } from '../../server/domains/unit/logic'
import { useApi } from '../lib/api'
import { searchKey } from '../lib/format'
import { Loading, useVisible } from '../parts/common'
import { ShopLinks } from '../parts/shop-links'
import { SkuForm } from '../parts/sku-form'
import { SkuPages } from '../parts/sku-pages'
import { UnitLinks } from './unit-detail'

/** openId: 開いている品目。new は新しい品目の登録 */
export const SkusPage = ({ openId }: { openId: number | 'new' | null }) => {
  const { data, error } = useApi<SkuCatalog>('/skus')
  const units = useApi<{ units: UnitListItem[] }>('/units').data?.units
  const pages = useApi<ProductPageList>('/product-pages').data?.pages
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [empty, setEmpty] = useState('')
  const [owned, setOwned] = useState('')
  const counts = useMemo(() => {
    const map = new Map<number, { held: number; all: number }>()
    for (const u of units ?? []) {
      if (u.skuId === null || u.kind !== 'normal') continue
      const c = map.get(u.skuId) ?? { held: 0, all: 0 }
      map.set(u.skuId, { held: c.held + (u.state === 'held' ? 1 : 0), all: c.all + 1 })
    }
    return map
  }, [units])
  const withPage = useMemo(() => new Set(pages?.map((p) => p.skuId)), [pages])
  const withOfficial = useMemo(() => new Set(pages?.filter((p) => p.isOfficial).map((p) => p.skuId)), [pages])
  const rows = useMemo(() => {
    const words = query.split(/\s+/).map(searchKey).filter(Boolean)
    return (data?.skus ?? []).filter((s) => {
      if (category !== '' && String(s.categoryId ?? 'none') !== category) return false
      if (empty === 'maker' && s.maker !== null) return false
      if (empty === 'jan' && s.jan !== null) return false
      if (empty === 'page' && withPage.has(s.id)) return false
      if (empty === 'official' && withOfficial.has(s.id)) return false
      const count = counts.get(s.id)
      if (owned === 'held' && !count?.held) return false
      if (owned === 'past' && (!count || count.held > 0)) return false
      if (owned === 'never' && count) return false
      const text = searchKey(`${s.name}\n${s.maker ?? ''}\n${s.jan ?? ''}`)
      return words.every((w) => text.includes(w) || String(s.id) === w)
    })
  }, [data, query, category, empty, owned, counts, withPage, withOfficial])
  const { visible, more } = useVisible(rows, `${category}/${empty}/${owned}/${query}`)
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
          <select aria-label="個体の有無" value={owned} disabled={!units} onChange={(e) => setOwned(e.target.value)}>
            <option value="">個体: すべて</option>
            <option value="held">手元にある</option>
            <option value="past">前に持っていた</option>
            <option value="never">個体の記録が無い</option>
          </select>
          <select aria-label="空の項目" value={empty} onChange={(e) => setEmpty(e.target.value)}>
            <option value="">空の項目: 絞らない</option>
            <option value="maker">メーカーが空</option>
            <option value="jan">JANが空</option>
            <option value="page" disabled={!pages}>
              ページが無い
            </option>
            <option value="official" disabled={!pages}>
              公式のページが無い
            </option>
          </select>
          <a className="button" href="#/skus/new">
            品目を登録
          </a>
        </div>
        <p className="muted">{rows.length.toLocaleString()}件</p>
        <table>
          <thead>
            <tr>
              {['ID', '名前', 'メーカー', '分類', 'JAN', '手元の数'].map((h) => (
                <th key={h} className={h === 'JAN' ? 'extra' : ''}>
                  {h}
                </th>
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
                <td className="extra">{s.jan ?? '―'}</td>
                <td className="number">{units ? (counts.get(s.id)?.held ?? 0) : '…'}</td>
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
              <SkuPages key={`pages-${open.id}`} skuId={open.id} />
              <ShopLinks sku={open} />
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
