import { useMemo, useState } from 'react'
import type { OrderList, OrderListItem } from '../../server/domains/order/logic'
import type { UnitListItem } from '../../server/domains/unit/logic'
import { changedOnly, send, useApi } from '../lib/api'
import { day, fromInputTime, fromNumber, fromText, searchKey, toInputTime, toText, yen } from '../lib/format'
import { Form, Loading, MemoField, PayerField, TextField, useVisible } from '../parts/common'
import { DealMethodField } from '../parts/trade-fields'
import { draftToInput, newDraft, UnitRows } from '../parts/unit-rows'
import { UnitLinks } from './unit-detail'

const EditForm = ({ order, sharing }: { order: OrderListItem; sharing: number }) => {
  const [v, setV] = useState({
    title: toText(order.title),
    dealMethodId: toText(order.dealMethodId),
    createdAt: toInputTime(order.createdAt),
    price: toText(order.price),
    fee: toText(order.fee),
    shippingPrice: toText(order.shippingPrice),
    buyerPaysShipping: order.buyerPaysShipping,
    externalOrderNumber: toText(order.externalOrderNumber),
    memo: toText(order.memo),
  })
  const [saved, setSaved] = useState(v)
  const set = (key: keyof typeof v) => (value: string) => setV((old) => ({ ...old, [key]: value }))
  const toBody = (x: typeof v) => ({
    title: fromText(x.title),
    dealMethodId: fromNumber(x.dealMethodId),
    createdAt: fromInputTime(x.createdAt),
    price: fromNumber(x.price),
    fee: fromNumber(x.fee),
    shippingPrice: fromNumber(x.shippingPrice),
    buyerPaysShipping: x.buyerPaysShipping,
    externalOrderNumber: fromText(x.externalOrderNumber),
    memo: fromText(x.memo),
  })
  const submit = async () => {
    await send('PATCH', `/orders/${order.id}`, changedOnly(toBody(saved), toBody(v)))
    setSaved(v)
  }
  return (
    <Form submit="変更を保存" onSubmit={submit}>
      <TextField label="取引のタイトル" value={v.title} onChange={set('title')} />
      <DealMethodField value={v.dealMethodId} onChange={set('dealMethodId')} />
      <TextField label="日時（日本時間）" type="datetime-local" value={v.createdAt} onChange={set('createdAt')} />
      <div className="row">
        <TextField label={order.isPurchase ? '購入額' : '売れた金額'} value={v.price} onChange={set('price')} numeric />
        {!order.isPurchase && <TextField label="手数料" value={v.fee} onChange={set('fee')} numeric />}
        <TextField label="送料" value={v.shippingPrice} onChange={set('shippingPrice')} numeric />
      </div>
      {!order.isPurchase && (
        <PayerField
          value={v.buyerPaysShipping}
          onChange={(buyerPaysShipping) => setV((old) => ({ ...old, buyerPaysShipping }))}
        />
      )}
      {sharing > 1 && (
        <p className="warn">
          この送料は、同じ配送の取引{sharing}件で分け合っています（この取引の分は{yen(order.shippingShare)}
          ）。変えると、他の取引の送料も変わります
        </p>
      )}
      <TextField label="外部の注文番号" value={v.externalOrderNumber} onChange={set('externalOrderNumber')} />
      <MemoField label="メモ" value={v.memo} onChange={set('memo')} />
    </Form>
  )
}

const AddUnits = ({ order, units }: { order: OrderListItem; units: UnitListItem[] }) => {
  const [rows, setRows] = useState(() => [newDraft()])
  const remainder = units.find((u) => u.kind === 'uninspected' && u.purchaseCostDistributionRatio !== null)
  const submit = async () => {
    await send('POST', `/purchases/${order.id}/units`, { units: rows.map(draftToInput) })
    setRows([newDraft()])
  }
  return (
    <Form submit="個体を足す" onSubmit={submit}>
      <p className={remainder ? 'muted' : 'warn'}>
        {remainder
          ? `足した分の比率を、未検品の残り（今の比率 ${remainder.purchaseCostDistributionRatio}）から引きます。他の個体の原価は変わりません`
          : '未検品の残りが無いので、足した分だけ、この取引の他の個体の原価が下がります。売却済みの個体があれば、その売却益も変わります'}
      </p>
      <UnitRows rows={rows} onChange={setRows} min={1} />
    </Form>
  )
}

const CancelOrder = (props: { order: OrderListItem; units: UnitListItem[]; sharing: number }) => {
  const { order, units, sharing } = props
  const kind = order.isPurchase ? '購入' : '販売'
  const used = order.isPurchase ? units.filter((u) => u.state !== 'held') : []
  return (
    <details>
      <summary>この{kind}を取り消す</summary>
      {used.length > 0 ? (
        <>
          <p className="warn">次の個体は、売ったか、ばらしています。先にそちらを取り消してください。</p>
          <ul className="links">
            {used.map((u) => (
              <li key={u.id}>
                <a href={u.saleOrderId === null ? `#/units/${u.id}` : `#/orders/${u.saleOrderId}`}>
                  {u.id} {u.saleOrderId === null ? 'ばらした個体を開く' : `販売${u.saleOrderId}を開く`}
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Form
          danger
          submit={`${kind}${order.id}を取り消す`}
          onSubmit={() => send('DELETE', `/${order.isPurchase ? 'purchases' : 'sales'}/${order.id}`, {}, '#/orders')}
        >
          <p>次の物を消します。消した記録は残らないので、戻すにはバックアップが要ります。</p>
          <ul>
            <li>
              {kind}の取引（{day(order.createdAt)}、{yen(order.price)}
              {order.memo !== null && '、メモあり'}）
            </li>
            {order.isPurchase && <li>この購入の個体{units.length}件（状態やメモも消えます）</li>}
            {sharing === 1 && <li>送料の記録（{yen(order.shippingPrice)}）</li>}
          </ul>
          <UnitLinks units={units} />
          {!order.isPurchase && <p>個体は消さず、「手元にある」に戻します。</p>}
          {sharing > 1 && (
            <p className="warn">
              送料は同じ配送の取引{sharing}件で分け合っているので残します。残りの取引の送料の取り分が増えます。
            </p>
          )}
        </Form>
      )}
    </details>
  )
}

const OrderPanel = ({ order, orders }: { order: OrderListItem; orders: OrderListItem[] }) => {
  const { data } = useApi<{ units: UnitListItem[] }>('/units')
  const ids = new Set(order.unitIds)
  const units = data?.units.filter((u) => ids.has(u.id)) ?? []
  const sharing = order.shippingId === null ? 0 : orders.filter((o) => o.shippingId === order.shippingId).length
  return (
    <aside className="panel">
      <a className="close" href="#/orders">
        閉じる
      </a>
      <h2>
        {order.isPurchase ? '購入' : '販売'} {order.id}
      </h2>
      <EditForm order={order} sharing={sharing} />
      <h3>個体 {order.unitIds.length}件</h3>
      <UnitLinks units={units} />
      {order.isPurchase && data && (
        <details>
          <summary>この購入に個体を足す</summary>
          <AddUnits order={order} units={units} />
        </details>
      )}
      {data && <CancelOrder order={order} units={units} sharing={sharing} />}
    </aside>
  )
}

export const OrdersPage = ({ openId }: { openId: number | null }) => {
  const { data, error } = useApi<OrderList>('/orders')
  const [query, setQuery] = useState('')
  const [side, setSide] = useState('')
  const orders = data?.orders
  const rows = useMemo(() => {
    const words = query.split(/\s+/).map(searchKey).filter(Boolean)
    return (orders ?? []).filter((o) => {
      if (side !== '' && o.isPurchase !== (side === 'purchase')) return false
      const text = searchKey(`${o.title ?? ''}\n${o.externalOrderNumber ?? ''}\n${o.dealMethod ?? ''}`)
      return words.every((w) => text.includes(w) || String(o.id) === w)
    })
  }, [orders, query, side])
  const { visible, more } = useVisible(rows, `${side}/${query}`)
  if (!orders) return <Loading error={error} />
  const open = orders.find((o) => o.id === openId)
  return (
    <div className={openId === null ? 'page' : 'page with-panel'}>
      <section className="list">
        <div className="toolbar">
          <input
            type="search"
            aria-label="取引を探す"
            placeholder="タイトル・注文番号・取引方法・IDで検索"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label="購入か販売か" value={side} onChange={(e) => setSide(e.target.value)}>
            <option value="">購入と販売</option>
            <option value="purchase">購入だけ</option>
            <option value="sale">販売だけ</option>
          </select>
          <a className="button" href="#/purchase">
            購入を登録
          </a>
        </div>
        <p className="muted">{rows.length.toLocaleString()}件</p>
        <table>
          <thead>
            <tr>
              {['ID', '', 'タイトル', '取引方法', '日付', '金額', '送料', '個体'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((o) => (
              <tr key={o.id} className={o.id === openId ? 'open' : ''}>
                <td className="number">{o.id}</td>
                <td>{o.isPurchase ? '購入' : '販売'}</td>
                <td className="name">
                  <a href={`#/orders/${o.id}`}>{o.title ?? 'タイトルなし'}</a>
                </td>
                <td>{o.dealMethod ?? '―'}</td>
                <td className="number">{day(o.createdAt)}</td>
                <td className="number">{yen(o.price)}</td>
                <td className="number">{yen(o.shippingShare)}</td>
                <td className="number">{o.unitIds.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {more}
      </section>
      {open && <OrderPanel key={open.id} order={open} orders={orders} />}
      {openId !== null && !open && (
        <aside className="panel">
          <p role="alert">取引が見つかりません</p>
        </aside>
      )}
    </div>
  )
}
