import { useMemo, useState } from 'react'
import type { SkuCatalog } from '../../server/domains/sku/logic'
import { useApi } from '../lib/api'
import { searchKey } from '../lib/format'

/** 品目を名前で探して選ぶ。空にもできる */
export const SkuPicker = (props: { value: number | null; onChange: (id: number | null) => void }) => {
  const { data } = useApi<SkuCatalog>('/skus')
  const [query, setQuery] = useState('')
  const current = data?.skus.find((s) => s.id === props.value)
  const found = useMemo(() => {
    const words = query.split(/\s+/).map(searchKey).filter(Boolean)
    if (words.length === 0) return []
    return (data?.skus ?? []).filter((s) => {
      const text = searchKey(`${s.name}\n${s.maker ?? ''}\n${s.jan ?? ''}`)
      return words.every((w) => text.includes(w))
    })
  }, [data, query])

  if (props.value !== null) {
    return (
      <div className="field">
        <span>品目</span>
        <div className="row">
          <strong>{current?.name ?? `ID ${props.value}`}</strong>
          <button type="button" onClick={() => props.onChange(null)}>
            外す
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="field">
      <label className="field">
        <span>品目</span>
        <input
          type="search"
          value={query}
          placeholder="名前・メーカー・JANで探す（空のままでもよい）"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        />
      </label>
      {query.trim() !== '' && (
        <ul className="picker">
          {found.slice(0, 20).map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => {
                  props.onChange(s.id)
                  setQuery('')
                }}
              >
                {s.name} <small>{s.maker ?? 'メーカー不明'}</small>
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="muted">見つかりません。「品目」の画面で登録できます</li>}
          {found.length > 20 && <li className="muted">ほか {found.length - 20}件。言葉を足して絞り込んでください</li>}
        </ul>
      )}
    </div>
  )
}
