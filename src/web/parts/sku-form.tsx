import { useState } from 'react'
import type { Sku, SkuCatalog } from '../../server/domains/sku/logic'
import { send, useApi } from '../lib/api'
import { fromNumber, fromText, toText } from '../lib/format'
import { findSimilarSkus } from '../lib/similar-skus'
import { Field, Form, TextField } from './common'

const SIMILAR = {
  jan: '同じJANの品目があります。同じ物なら、そちらを使ってください:',
  makerAndName: 'メーカーと名前が同じ品目があります:',
  name: '名前だけが同じ品目があります:',
}

export const SkuForm = (props: { sku?: Sku; name?: string; onSaved?: (sku: Sku) => void }) => {
  const { data } = useApi<SkuCatalog>('/skus')
  const s = props.sku
  const [v, setV] = useState({
    name: s?.name ?? props.name ?? '',
    maker: toText(s?.maker ?? null),
    categoryId: toText(s?.categoryId ?? null),
    jan: toText(s?.jan ?? null),
    width: toText(s?.width ?? null),
    depth: toText(s?.depth ?? null),
    height: toText(s?.height ?? null),
    weight: toText(s?.weight ?? null),
  })
  const set = (key: keyof typeof v) => (value: string) => setV((old) => ({ ...old, [key]: value }))
  const similar = findSimilarSkus(data?.skus ?? [], { id: s?.id ?? null, name: v.name, maker: v.maker, jan: v.jan })

  const submit = async () => {
    const body = {
      name: v.name,
      maker: fromText(v.maker),
      categoryId: fromNumber(v.categoryId),
      jan: fromText(v.jan),
      width: fromNumber(v.width),
      depth: fromNumber(v.depth),
      height: fromNumber(v.height),
      weight: fromNumber(v.weight),
    }
    const saved = s ? await send<Sku>('PATCH', `/skus/${s.id}`, body) : await send<Sku>('POST', '/skus', body)
    props.onSaved?.(saved)
  }
  const addCategory = async () => {
    const name = window.prompt('新しい分類の名前')
    if (!name?.trim()) return
    try {
      const created = await send<{ id: number }>('POST', '/categories', { name })
      set('categoryId')(String(created.id))
    } catch (e) {
      window.alert((e as Error).message)
    }
  }

  return (
    <Form submit={s ? '品目を保存' : '品目を登録'} onSubmit={submit}>
      <TextField label="名前" value={v.name} onChange={set('name')} required />
      <TextField label="メーカー" value={v.maker} onChange={set('maker')} />
      <div className="row">
        <Field label="分類">
          <select value={v.categoryId} onChange={(e) => set('categoryId')(e.target.value)}>
            <option value="">未入力</option>
            {data?.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <button type="button" onClick={addCategory}>
          分類を足す
        </button>
      </div>
      <TextField label="JAN" value={v.jan} onChange={set('jan')} note="箱のバーコードの数字。分からなければ空にする" />
      {similar.map(({ sku, reason }) => (
        <p key={sku.id} className={reason === 'name' ? 'muted' : 'warn'}>
          {SIMILAR[reason]} <a href={`#/skus/${sku.id}`}>{sku.name}</a>（ID {sku.id}、{sku.maker ?? 'メーカー不明'}
          {sku.jan ? `、JAN ${sku.jan}` : ''}）
        </p>
      ))}
      <div className="row">
        <TextField label="幅 cm" value={v.width} onChange={set('width')} numeric />
        <TextField label="奥行 cm" value={v.depth} onChange={set('depth')} numeric />
        <TextField label="高さ cm" value={v.height} onChange={set('height')} numeric />
        <TextField label="重さ g" value={v.weight} onChange={set('weight')} numeric />
      </div>
      <small className="muted">寸法と重さは、梱包した状態の値です</small>
    </Form>
  )
}
