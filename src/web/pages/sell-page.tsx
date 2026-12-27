import { useState } from 'react'
import type { OrderList } from '../../server/domains/order/logic'
import type { UnitListItem } from '../../server/domains/unit/logic'
import { send, useApi } from '../lib/api'
import { buyerPaysShipping, estimateFee } from '../lib/fee'
import { fromNumber, toText, yen } from '../lib/format'
import { sharedShippingRatio } from '../lib/unit-filter'
import { Form, Loading, TextField } from '../parts/common'
import { EMPTY_TRADE, TradeFields, tradeToInput } from '../parts/trade-fields'
import { UnitLinks } from './unit-detail'

const SellForm = ({ units }: { units: UnitListItem[] }) => {
  const { data } = useApi<OrderList>('/orders')
  const [trade, setTrade] = useState({ ...EMPTY_TRADE, title: units[0]?.name ?? '' })
  // 手で直すまでは、料率から求めた値を出す
  const [typedFee, setTypedFee] = useState<string | null>(null)
  const method = data?.dealMethods.find((m) => String(m.id) === trade.dealMethodId)?.name ?? ''
  const price = fromNumber(trade.price)
  const fee = typedFee ?? toText(price === null || Number.isNaN(price) ? null : estimateFee(method, price))
  const sharedId = fromNumber(trade.sharedOrderId)
  const byBuyer = buyerPaysShipping(method)
  const shipping = byBuyer ? 0 : sharedId === null ? fromNumber(trade.shippingPrice) : null
  const cost = units.reduce<number | null>((a, u) => (a === null || u.cost === null ? null : a + u.cost), 0)
  const feeValue = fromNumber(fee)
  const profit =
    price === null || feeValue === null || shipping === null || cost === null || units.some((u) => u.state === 'split')
      ? null
      : price - feeValue - shipping - cost

  const submit = async () => {
    const created = await send<{ orderId: number }>('POST', '/sales', {
      ...tradeToInput(trade),
      fee: feeValue,
      shippingFeeDistributionRatio: sharedShippingRatio(data?.orders ?? [], sharedId),
      unitIds: units.map((u) => u.id),
    })
    window.location.hash = `#/orders/${created.orderId}`
  }
  return (
    <Form submit="販売を登録" onSubmit={submit}>
      <TradeFields value={trade} onChange={setTrade} isPurchase={false} />
      <TextField
        label="手数料"
        value={fee}
        onChange={setTypedFee}
        note="ヤフオク・メルカリ・ラクマは料率から求めた値を入れています。実際に引かれた額と違えば直してください"
        numeric
      />
      <p className="muted">
        {byBuyer
          ? 'この取引方法の送料は、買い手が別に払うものとして、売却益から引きません'
          : '送料は売り手の負担として、売却益から引きます'}
      </p>
      <dl>
        <dt>原価</dt>
        <dd>{yen(cost)}</dd>
        <dt>売却益の見込み</dt>
        <dd>{profit === null ? '空欄があるので計算できません' : yen(profit)}</dd>
      </dl>
    </Form>
  )
}

export const SellPage = ({ ids }: { ids: number[] }) => {
  const { data, error } = useApi<{ units: UnitListItem[] }>('/units')
  if (!data) return <Loading error={error} />
  const units = ids.flatMap((id) => data.units.find((u) => u.id === id) ?? [])
  if (units.length === 0) return <p role="alert">売る個体が選ばれていません</p>
  return (
    <div className="page narrow">
      <h2>販売を登録</h2>
      <UnitLinks units={units} />
      <SellForm units={units} />
    </div>
  )
}
