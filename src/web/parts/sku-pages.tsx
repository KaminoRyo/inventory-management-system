import { useState } from 'react'
import type { ProductPage, ProductPageList, Site } from '../../server/domains/sku/logic'
import { changedOnly, send, useApi } from '../lib/api'
import { fromText, toText } from '../lib/format'
import { Form, Loading, MemoField, TextField, YesNoField } from './common'

const PageRow = ({ page, site }: { page: ProductPage; site: Site | undefined }) => {
  const before = { isOfficial: page.isOfficial, memo: page.memo }
  const [isOfficial, setOfficial] = useState(page.isOfficial)
  const [memo, setMemo] = useState(toText(page.memo))
  const remove = async () => {
    if (!window.confirm(`このページを品目から外します\n${page.url}`)) return
    try {
      await send('DELETE', `/product-pages/${page.id}`, {})
    } catch (e) {
      window.alert((e as Error).message)
    }
  }
  return (
    <li>
      <a href={page.url} target="_blank" rel="noreferrer" title={page.url}>
        {site?.name ?? page.url}
      </a>{' '}
      {page.isOfficial && <span className="tag">公式</span>}
      {site?.isShop && <span className="tag">販売</span>}
      {page.memo && <small>{page.memo}</small>}
      <details>
        <summary>直す</summary>
        <p className="muted url">{page.url}</p>
        <Form
          submit="ページを保存"
          onSubmit={() =>
            send('PATCH', `/product-pages/${page.id}`, changedOnly(before, { isOfficial, memo: fromText(memo) }))
          }
        >
          <YesNoField label="メーカー自身のページか" value={isOfficial} onChange={setOfficial} />
          <MemoField label="メモ" value={memo} onChange={setMemo} />
        </Form>
        <button type="button" className="danger" onClick={remove}>
          外す
        </button>
      </details>
    </li>
  )
}

const AddPage = ({ skuId }: { skuId: number }) => {
  const [url, setUrl] = useState('')
  const [isOfficial, setOfficial] = useState<boolean | null>(null)
  const submit = async () => {
    await send('POST', `/skus/${skuId}/pages`, { url, isOfficial })
    setUrl('')
    setOfficial(null)
  }
  return (
    <Form submit="ページを足す" onSubmit={submit}>
      <TextField label="ページのURL" type="url" value={url} onChange={setUrl} required />
      <YesNoField label="メーカー自身のページか" value={isOfficial} onChange={setOfficial} />
    </Form>
  )
}

/** 品目に付いた、公式サイトと販売サイトのページ。公式を先に出す */
export const SkuPages = ({ skuId }: { skuId: number }) => {
  const { data, error } = useApi<ProductPageList>('/product-pages')
  if (!data) return <Loading error={error} />
  const sites = new Map(data.sites.map((s) => [s.id, s]))
  const pages = data.pages
    .filter((p) => p.skuId === skuId)
    .sort((a, b) => Number(b.isOfficial ?? false) - Number(a.isOfficial ?? false) || a.id - b.id)
  return (
    <>
      <h3>この品目のページ</h3>
      {pages.length === 0 && <p className="muted">まだありません</p>}
      <ul className="links">
        {pages.map((p) => (
          <PageRow key={p.id} page={p} site={sites.get(p.siteId)} />
        ))}
      </ul>
      <details>
        <summary>ページを足す</summary>
        <AddPage skuId={skuId} />
      </details>
    </>
  )
}
