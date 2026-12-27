import { useMemo, useState } from 'react'
import type { Wish, WishStatus } from '../../server/domains/wish/logic'
import { changedOnly, send, useApi } from '../lib/api'
import { day, fromNumber, fromText, searchKey, toText, yen } from '../lib/format'
import { Field, Form, Loading, MemoField, TextField, useVisible } from '../parts/common'
import { SkuPicker } from '../parts/sku-picker'

const STATUSES: [WishStatus, string][] = [
  ['buy', '買う'],
  ['hold', '保留'],
  ['reserved', '予約済み'],
  ['skip', '見送る'],
]
type Tab = WishStatus | 'none' | 'all'
const TABS: [Tab, string][] = [['none', '未振り分け'], ...STATUSES, ['all', 'すべて']]

const inTab = (w: Wish, tab: Tab) => tab === 'all' || (w.status ?? 'none') === tab
const siteOf = (w: Wish) => (w.url === null ? null : new URL(w.url).hostname.replace(/^www\./, ''))
const month = (value: string | null) => (value === null ? '―' : value.replace('-', '年').replace(/年0?(\d+)$/, '年$1月'))

const StatusSelect = (props: { value: WishStatus | null; onChange: (value: WishStatus | null) => void }) => (
  <select
    aria-label="振り分け"
    value={props.value ?? ''}
    onChange={(e) => props.onChange((e.target.value || null) as WishStatus | null)}
  >
    <option value="">未振り分け</option>
    {STATUSES.map(([key, label]) => (
      <option key={key} value={key}>
        {label}
      </option>
    ))}
  </select>
)

const WishForm = ({ wish, preset }: { wish?: Wish; preset?: URLSearchParams }) => {
  const [v, setV] = useState({
    title: wish?.title ?? preset?.get('title') ?? '',
    url: wish?.url ?? preset?.get('url') ?? '',
    status: wish?.status ?? null,
    skuId: wish?.skuId ?? null,
    maker: toText(wish?.maker ?? null),
    shop: toText(wish?.shop ?? null),
    price: toText(wish?.price ?? null),
    releaseMonth: toText(wish?.releaseMonth ?? null),
    memo: toText(wish?.memo ?? null),
  })
  const [saved, setSaved] = useState(v)
  const set = (over: Partial<typeof v>) => setV((old) => ({ ...old, ...over }))
  const toBody = (x: typeof v) => ({
    title: x.title.trim(),
    url: fromText(x.url),
    status: x.status,
    skuId: x.skuId,
    maker: fromText(x.maker),
    shop: fromText(x.shop),
    price: fromNumber(x.price),
    releaseMonth: fromText(x.releaseMonth),
    memo: fromText(x.memo),
  })
  const submit = async () => {
    if (wish) {
      await send('PATCH', `/wishes/${wish.id}`, changedOnly(toBody(saved), toBody(v)))
      setSaved(v)
    } else {
      const created = await send<Wish>('POST', '/wishes', toBody(v))
      window.location.hash = `#/wishes/${created.id}`
    }
  }
  return (
    <Form submit={wish ? '変更を保存' : '登録'} onSubmit={submit}>
      <TextField label="URL" type="url" value={v.url} onChange={(url) => set({ url })} />
      <TextField label="商品名" value={v.title} onChange={(title) => set({ title })} required />
      <Field label="振り分け">
        <StatusSelect value={v.status} onChange={(status) => set({ status })} />
      </Field>
      <div className="row">
        <TextField label="価格" value={v.price} onChange={(price) => set({ price })} numeric />
        <TextField
          label="発売予定の月"
          type="month"
          value={v.releaseMonth}
          onChange={(releaseMonth) => set({ releaseMonth })}
        />
      </div>
      <div className="row">
        <TextField label="メーカー" value={v.maker} onChange={(maker) => set({ maker })} />
        <TextField label="購入先" value={v.shop} onChange={(shop) => set({ shop })} />
      </div>
      <SkuPicker value={v.skuId} onChange={(skuId) => set({ skuId })} />
      <MemoField label="メモ" value={v.memo} onChange={(memo) => set({ memo })} />
    </Form>
  )
}

/** React は javascript: のリンクを止めるので、属性として直接付ける */
const Bookmarklet = () => (
  <details>
    <summary>見ているページを、ブラウザのボタンから登録する</summary>
    <p>
      次のリンクを、ブラウザのブックマークバーにドラッグして置いてください。商品ページを開いて押すと、URLと商品名が入った登録画面が開きます。
    </p>
    <a
      className="button"
      ref={(a) =>
        a?.setAttribute(
          'href',
          `javascript:void(window.open('${window.location.origin}/#/wishes/new?url='+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title)))`,
        )
      }
      onClick={(e) => e.preventDefault()}
    >
      気になるに登録
    </a>
  </details>
)

export const WishesPage = ({ openId, query: preset }: { openId: number | 'new' | null; query: string }) => {
  const { data, error } = useApi<{ wishes: Wish[] }>('/wishes')
  const [tab, setTab] = useState<Tab>('none')
  const [query, setQuery] = useState('')
  const [site, setSite] = useState('')
  const [failed, setFailed] = useState<string>()
  const wishes = data?.wishes
  const sites = useMemo(() => {
    const counts = new Map<string, number>()
    for (const w of wishes ?? []) {
      const s = siteOf(w)
      if (s) counts.set(s, (counts.get(s) ?? 0) + 1)
    }
    return [...counts].sort((a, b) => b[1] - a[1])
  }, [wishes])
  const rows = useMemo(() => {
    const words = query.split(/\s+/).map(searchKey).filter(Boolean)
    return (wishes ?? []).filter((w) => {
      if (!inTab(w, tab) || (site !== '' && siteOf(w) !== site)) return false
      const text = searchKey(`${w.title}\n${w.maker ?? ''}\n${w.shop ?? ''}`)
      return words.every((x) => text.includes(x))
    })
  }, [wishes, tab, site, query])
  const { visible, more } = useVisible(rows, `${tab}/${site}/${query}`)
  const move = async (id: number, status: WishStatus | null) => {
    try {
      setFailed(undefined)
      await send('PATCH', `/wishes/${id}`, { status })
    } catch (e) {
      setFailed((e as Error).message)
    }
  }
  if (!wishes) return <Loading error={error} />
  const open = wishes.find((w) => w.id === openId)
  return (
    <div className={openId === null ? 'page' : 'page with-panel'}>
      <section className="list">
        <div className="toolbar">
          <input
            type="search"
            aria-label="気になる商品を探す"
            placeholder="商品名・メーカー・購入先で検索"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label="サイト" value={site} onChange={(e) => setSite(e.target.value)}>
            <option value="">サイト: すべて</option>
            {sites.map(([name, count]) => (
              <option key={name} value={name}>
                {name}（{count}）
              </option>
            ))}
          </select>
          <a className="button" href="#/wishes/new">
            登録
          </a>
        </div>
        <div className="tabs">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>
              {label} {wishes.filter((w) => inTab(w, key)).length}
            </button>
          ))}
        </div>
        <Bookmarklet />
        {failed && <p role="alert">{failed}</p>}
        <p className="muted">{rows.length}件</p>
        <table>
          <thead>
            <tr>
              <th>振り分け</th>
              <th>商品名</th>
              <th>サイト</th>
              <th className="extra">メーカー</th>
              <th>価格</th>
              <th>発売予定</th>
              <th>追加日</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.map((w) => (
              <tr key={w.id} className={w.id === openId ? 'open' : ''}>
                <td>
                  <StatusSelect value={w.status} onChange={(status) => move(w.id, status)} />
                </td>
                <td className="name">
                  {w.url === null ? (
                    w.title
                  ) : (
                    <a href={w.url} target="_blank" rel="noreferrer">
                      {w.title}
                    </a>
                  )}
                </td>
                <td>{siteOf(w) ?? w.shop ?? '―'}</td>
                <td className="extra">{w.maker ?? '―'}</td>
                <td className="number">{w.price === null ? '―' : yen(w.price)}</td>
                <td className="number">{month(w.releaseMonth)}</td>
                <td className="number">{day(w.addedAt)}</td>
                <td>
                  <a href={`#/wishes/${w.id}`}>編集</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {more}
      </section>
      {openId !== null && (
        <aside className="panel">
          <a className="close" href="#/wishes">
            閉じる
          </a>
          {openId === 'new' ? (
            <>
              <h2>気になる商品を登録</h2>
              <WishForm key={preset} preset={new URLSearchParams(preset)} />
            </>
          ) : open ? (
            <>
              <h2>気になる商品 {open.id}</h2>
              {/* 一覧の側で振り分けを変えたら、入力欄も合わせる */}
              <WishForm key={`${open.id}/${open.status}`} wish={open} />
            </>
          ) : (
            <p role="alert">気になる商品が見つかりません</p>
          )}
        </aside>
      )}
    </div>
  )
}
