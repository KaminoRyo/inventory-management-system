import type { OrderList } from '../../server/domains/order/logic'
import { send, useApi } from '../lib/api'
import { fromInputTime, fromNumber, fromText } from '../lib/format'
import { Field, MemoField, TextField } from './common'

export type TradeDraft = {
  title: string
  dealMethodId: string
  createdAt: string
  price: string
  shippingPrice: string
  sharedOrderId: string
  externalOrderNumber: string
  memo: string
}

export const EMPTY_TRADE: TradeDraft = {
  title: '',
  dealMethodId: '',
  createdAt: '',
  price: '',
  shippingPrice: '',
  sharedOrderId: '',
  externalOrderNumber: '',
  memo: '',
}

export const tradeToInput = (t: TradeDraft) => ({
  title: t.title,
  dealMethodId: fromNumber(t.dealMethodId),
  createdAt: fromInputTime(t.createdAt),
  price: fromNumber(t.price),
  shippingPrice: t.sharedOrderId.trim() === '' ? fromNumber(t.shippingPrice) : null,
  sharedShippingOrderId: fromNumber(t.sharedOrderId),
  externalOrderNumber: fromText(t.externalOrderNumber),
  memo: fromText(t.memo),
})

export const DealMethodField = (props: { value: string; onChange: (value: string) => void; required?: boolean }) => {
  const { data } = useApi<OrderList>('/orders')
  const add = async () => {
    const name = window.prompt('新しい取引方法（店・サイト）の名前')
    if (!name?.trim()) return
    try {
      const created = await send<{ id: number }>('POST', '/deal-methods', { name })
      props.onChange(String(created.id))
    } catch (e) {
      window.alert((e as Error).message)
    }
  }
  return (
    <div className="row">
      <Field label="取引方法">
        <select value={props.value} required={props.required} onChange={(e) => props.onChange(e.target.value)}>
          <option value="">{props.required ? '選んでください' : '未入力'}</option>
          {data?.dealMethods.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </Field>
      <button type="button" onClick={add}>
        取引方法を足す
      </button>
    </div>
  )
}

/** 購入と販売の登録で共通の入力欄 */
export const TradeFields = (props: {
  value: TradeDraft
  onChange: (value: TradeDraft) => void
  isPurchase: boolean
}) => {
  const { data } = useApi<OrderList>('/orders')
  const t = props.value
  const set = (key: keyof TradeDraft) => (value: string) => props.onChange({ ...t, [key]: value })
  const sharedId = fromNumber(t.sharedOrderId)
  const shared = data?.orders.find((o) => o.id === sharedId)
  return (
    <>
      <TextField label="取引のタイトル" value={t.title} onChange={set('title')} required />
      <DealMethodField value={t.dealMethodId} onChange={set('dealMethodId')} required />
      <TextField
        label="日時（日本時間）"
        type="datetime-local"
        value={t.createdAt}
        onChange={set('createdAt')}
        required={!props.isPurchase}
        {...(props.isPurchase ? { note: '分からなければ空にする' } : {})}
      />
      <div className="row">
        <TextField
          label={props.isPurchase ? '購入額' : '売れた金額'}
          value={t.price}
          onChange={set('price')}
          required={!props.isPurchase}
          numeric
        />
        {t.sharedOrderId.trim() === '' && (
          <TextField
            label="送料"
            value={t.shippingPrice}
            onChange={set('shippingPrice')}
            note="送料が無ければ0、分からなければ空"
            numeric
          />
        )}
      </div>
      <TextField
        label="同じ配送の取引のID"
        value={t.sharedOrderId}
        onChange={set('sharedOrderId')}
        note="まとめて配送された取引があるときだけ。その取引の送料を分け合います"
        numeric
      />
      {sharedId !== null && (
        <p className={shared && shared.isPurchase === props.isPurchase ? 'muted' : 'warn'}>
          {shared && shared.isPurchase === props.isPurchase
            ? `${shared.title ?? 'タイトルなし'} と同じ配送にします`
            : 'その番号の取引とは、同じ配送にできません'}
        </p>
      )}
      <TextField label="外部の注文番号" value={t.externalOrderNumber} onChange={set('externalOrderNumber')} />
      <MemoField label="メモ" value={t.memo} onChange={set('memo')} />
    </>
  )
}
