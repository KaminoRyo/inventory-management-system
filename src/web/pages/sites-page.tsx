import { useState } from 'react'
import type { ProductPageList, Site } from '../../server/domains/sku/logic'
import { changedOnly, send, useApi } from '../lib/api'
import { Form, Loading, TextField, YesNoField } from '../parts/common'

const SiteForm = ({ site }: { site: Site }) => {
  const [v, setV] = useState({ name: site.name, isShop: site.isShop })
  return (
    <Form
      submit="サイトを保存"
      onSubmit={() => send('PATCH', `/sites/${site.id}`, changedOnly({ name: site.name, isShop: site.isShop }, v))}
    >
      <TextField label="名前" value={v.name} onChange={(name) => setV({ ...v, name })} required />
      <YesNoField label="商品を売っているか" value={v.isShop} onChange={(isShop) => setV({ ...v, isShop })} />
    </Form>
  )
}

/** サイトの一覧。サイトの行は、品目にページを足すと自動でできる */
export const SitesPage = ({ openId }: { openId: number | null }) => {
  const { data, error } = useApi<ProductPageList>('/product-pages')
  if (!data) return <Loading error={error} />
  const counts = new Map<number, number>()
  for (const p of data.pages) counts.set(p.siteId, (counts.get(p.siteId) ?? 0) + 1)
  const rows = [...data.sites].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.id - b.id)
  const open = data.sites.find((s) => s.id === openId)
  return (
    <div className={openId === null ? 'page' : 'page with-panel'}>
      <section className="list">
        <p className="muted">{rows.length}件。品目にページを足すと、そのサイトがここに加わります</p>
        <table>
          <thead>
            <tr>
              {['名前', 'アドレス', '売っているか', 'ページの数'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className={s.id === openId ? 'open' : ''}>
                <td className="name">
                  <a href={`#/sites/${s.id}`}>{s.name}</a>
                </td>
                <td>{s.host}</td>
                <td>{s.isShop === null ? '―' : s.isShop ? 'はい' : 'いいえ'}</td>
                <td className="number">{counts.get(s.id) ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {openId !== null && (
        <aside className="panel">
          <a className="close" href="#/sites">
            閉じる
          </a>
          {open ? (
            <>
              <h2>{open.name}</h2>
              <SiteForm key={open.id} site={open} />
            </>
          ) : (
            <p role="alert">サイトが見つかりません</p>
          )}
        </aside>
      )}
    </div>
  )
}
