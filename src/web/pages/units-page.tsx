import { useMemo, useState } from 'react'
import type { UnitListItem } from '../../server/domains/unit/logic'
import { useApi } from '../lib/api'
import { day, yen } from '../lib/format'
import { filterUnits, INITIAL_FILTER, inTab, type UnitFilter, type UnitSort, type UnitTab } from '../lib/unit-filter'
import { Loading, useVisible } from '../parts/common'
import { UnitDetailPanel } from './unit-detail'

const TABS: [UnitTab, string][] = [
  ['held', '手元にある'],
  ['sold', '売却済み'],
  ['uninspected', '未検品の残り'],
  ['all', 'すべて'],
]
const COLUMNS: [UnitSort, string][] = [
  ['id', 'ID'],
  ['name', '品目名'],
  ['category', '分類'],
  ['maker', 'メーカー'],
  ['statusRank', '状態'],
  ['cost', '原価'],
  ['purchasedAt', '購入日'],
]

export const stateLabel = (u: UnitListItem): string => {
  if (u.kind === 'uninspected') return '未検品の残り'
  if (u.kind === 'unmanaged') return '管理対象外'
  return { held: 'ある', sold: '売却済み', split: 'ばらした' }[u.state]
}

export const UnitName = ({ unit }: { unit: UnitListItem }) => (
  <>
    {unit.nameSource === 'order' && <span className="tag">取引</span>}
    {unit.name ?? <span className="muted">名前なし</span>}
  </>
)

// 画面を移っても、絞り込みと選んだ個体を残す
let keptFilter = INITIAL_FILTER
let keptSelection: ReadonlySet<number> = new Set()

export const UnitsPage = ({ openId }: { openId: number | null }) => {
  const { data, error } = useApi<{ units: UnitListItem[] }>('/units')
  const [filter, setFilterState] = useState(keptFilter)
  const [selected, setSelectedState] = useState(keptSelection)
  const setFilter = (over: Partial<UnitFilter>) => setFilterState((old) => (keptFilter = { ...old, ...over }))
  const setSelected = (ids: ReadonlySet<number>) => setSelectedState((keptSelection = ids))

  const units = data?.units
  const rows = useMemo(() => (units ? filterUnits(units, filter) : []), [units, filter])
  const { visible, more } = useVisible(rows, JSON.stringify(filter))
  const categories = useMemo(() => [...new Set(units?.flatMap((u) => u.category ?? []))].sort(), [units])
  if (!units) return <Loading error={error} />

  const sellable = units.filter((u) => selected.has(u.id) && u.kind === 'normal' && u.state !== 'sold')
  const toggle = (id: number) => {
    const ids = new Set(selected)
    if (!ids.delete(id)) ids.add(id)
    setSelected(ids)
  }
  const sortBy = (sort: UnitSort) =>
    setFilter(filter.sort === sort ? { descending: !filter.descending } : { sort, descending: sort === 'id' })
  const total = rows.reduce((a, u) => a + (u.cost ?? 0), 0)

  return (
    <div className={openId === null ? 'page' : 'page with-panel'}>
      <section className="list">
        {error && <Loading error={error} />}
        <div className="toolbar">
          <input
            type="search"
            aria-label="個体を探す"
            placeholder="名前・メーカー・IDで検索"
            value={filter.query}
            onChange={(e) => setFilter({ query: e.target.value })}
          />
          <a className="button" href="#/purchase">
            購入を登録
          </a>
        </div>
        <div className="tabs">
          {TABS.map(([tab, label]) => (
            <button key={tab} type="button" aria-pressed={filter.tab === tab} onClick={() => setFilter({ tab })}>
              {label} {units.filter((u) => inTab(u, tab)).length.toLocaleString()}
            </button>
          ))}
        </div>
        <div className="toolbar">
          <select aria-label="分類" value={filter.category} onChange={(e) => setFilter({ category: e.target.value })}>
            <option value="">分類: すべて</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
            <option value="none">分類が空</option>
          </select>
          <select aria-label="状態" value={filter.rank} onChange={(e) => setFilter({ rank: e.target.value })}>
            <option value="">状態: すべて</option>
            {[5, 4, 3, 2, 1].map((r) => (
              <option key={r}>{r}</option>
            ))}
            <option value="none">状態が空</option>
          </select>
          {(
            [
              ['canSell', '売ってよい物だけ'],
              ['noSku', '品目なしだけ'],
              ['noCost', '原価不明だけ'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="check">
              <input type="checkbox" checked={filter[key]} onChange={(e) => setFilter({ [key]: e.target.checked })} />
              {label}
            </label>
          ))}
        </div>
        <p className="muted">
          {rows.length.toLocaleString()}件、原価の合計 {yen(total)}
          {rows.some((u) => u.cost === null) && `（原価不明の${rows.filter((u) => u.cost === null).length}件を除く）`}
        </p>
        {selected.size > 0 && (
          <div className="selection">
            {selected.size}件を選択中
            {sellable.length === selected.size ? (
              <a className="button primary" href={`#/sell/${[...selected].join(',')}`}>
                販売を登録
              </a>
            ) : (
              <span className="warn">売却済みか仮の行が含まれているので、販売を登録できません</span>
            )}
            <button type="button" onClick={() => setSelected(new Set())}>
              選択を外す
            </button>
          </div>
        )}
        <table>
          <thead>
            <tr>
              <th aria-label="選択" />
              {COLUMNS.map(([key, label]) => (
                <th
                  key={key}
                  className={key === 'category' || key === 'maker' ? 'extra' : undefined}
                  aria-sort={filter.sort === key ? (filter.descending ? 'descending' : 'ascending') : 'none'}
                >
                  <button type="button" onClick={() => sortBy(key)}>
                    {label}
                    {filter.sort === key && (filter.descending ? ' ▼' : ' ▲')}
                  </button>
                </th>
              ))}
              <th>手元</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((u) => (
              <tr key={u.id} className={u.id === openId ? 'open' : ''}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`${u.id}を選ぶ`}
                    checked={selected.has(u.id)}
                    onChange={() => toggle(u.id)}
                  />
                </td>
                <td className="number">{u.id}</td>
                <td className="name">
                  <a href={`#/units/${u.id}`}>
                    <UnitName unit={u} />
                  </a>
                </td>
                <td className="extra">{u.category ?? '―'}</td>
                <td className="extra">{u.maker ?? '―'}</td>
                <td className="number" title={u.statusComment ?? undefined}>
                  {u.statusRank ?? '―'}
                  {u.statusComment && '＊'}
                </td>
                <td className="number">{yen(u.cost)}</td>
                <td className="number">{day(u.purchasedAt)}</td>
                <td>{stateLabel(u)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted">当てはまる個体はありません</p>}
        {more}
      </section>
      {openId !== null && <UnitDetailPanel key={openId} id={openId} />}
    </div>
  )
}
