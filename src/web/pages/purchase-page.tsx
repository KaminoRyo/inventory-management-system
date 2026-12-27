import { useState } from 'react'
import type { OrderList } from '../../server/domains/order/logic'
import { send, useApi } from '../lib/api'
import { fromNumber } from '../lib/format'
import { sharedShippingRatio } from '../lib/unit-filter'
import { Form } from '../parts/common'
import { EMPTY_TRADE, TradeFields, tradeToInput } from '../parts/trade-fields'
import { draftToInput, newDraft, UnitRows } from '../parts/unit-rows'

export const PurchasePage = () => {
  const { data } = useApi<OrderList>('/orders')
  const [trade, setTrade] = useState(EMPTY_TRADE)
  const [rows, setRows] = useState(() => [newDraft()])
  const sharedId = fromNumber(trade.sharedOrderId)
  const price = fromNumber(trade.price)
  const shipping = fromNumber(trade.shippingPrice)
  // 同じ配送を分け合うときの送料の取り分は、登録するまで決まらない
  const total = price === null || shipping === null || sharedId !== null ? null : price + shipping

  const submit = async () => {
    const created = await send<{ orderId: number }>('POST', '/purchases', {
      ...tradeToInput(trade),
      shippingFeeDistributionRatio: sharedShippingRatio(data?.orders ?? [], sharedId),
      units: rows.map(draftToInput),
    })
    window.location.hash = `#/orders/${created.orderId}`
  }
  return (
    <div className="page narrow">
      <h2>購入を登録</h2>
      <Form submit="購入を登録" onSubmit={submit}>
        <TradeFields value={trade} onChange={setTrade} isPurchase />
        <h3>届いた個体</h3>
        <p className="muted">
          購入額と送料の合計を、比率で割り振ります。中身を調べきれていない分は「未検品の残り」にしておくと、後から個体を足せます。
        </p>
        <UnitRows rows={rows} onChange={setRows} min={1} total={total} />
      </Form>
    </div>
  )
}
