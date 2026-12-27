import { useState } from 'react'
import type { UnitDetail, UnitListItem, UnitTrade } from '../../server/domains/unit/logic'
import { changedOnly, send, useApi } from '../lib/api'
import { day, fromNumber, fromText, toText, yen } from '../lib/format'
import { Form, Loading, MemoField, TextField, YesNoField } from '../parts/common'
import { SkuPicker } from '../parts/sku-picker'
import { draftToInput, KindField, newDraft, RankField, UnitRows } from '../parts/unit-rows'
import { stateLabel, UnitName } from './units-page'

const EditForm = ({ unit }: { unit: UnitListItem }) => {
  const [v, setV] = useState({
    skuId: unit.skuId,
    kind: unit.kind,
    rank: toText(unit.statusRank),
    comment: toText(unit.statusComment),
    canSell: unit.canSell,
    isLabeled: unit.isLabeled,
    ratio: toText(unit.purchaseCostDistributionRatio),
    memo: toText(unit.memo),
  })
  const [saved, setSaved] = useState(v)
  const set = (over: Partial<typeof v>) => setV((old) => ({ ...old, ...over }))
  const toBody = (x: typeof v) => ({
    skuId: x.skuId,
    kind: x.kind,
    statusRank: fromNumber(x.rank),
    statusComment: fromText(x.comment),
    canSell: x.canSell,
    isLabeled: x.isLabeled,
    purchaseCostDistributionRatio: fromNumber(x.ratio),
    memo: fromText(x.memo),
  })
  const submit = async () => {
    await send('PATCH', `/units/${unit.id}`, changedOnly(toBody(saved), toBody(v)))
    setSaved(v)
  }
  return (
    <Form submit="変更を保存" onSubmit={submit}>
      <SkuPicker value={v.skuId} onChange={(skuId) => set({ skuId })} />
      <div className="row">
        <RankField value={v.rank} onChange={(rank) => set({ rank })} />
        <YesNoField label="売ってよい" value={v.canSell} onChange={(canSell) => set({ canSell })} />
        <YesNoField label="ラベルを貼った" value={v.isLabeled} onChange={(isLabeled) => set({ isLabeled })} />
      </div>
      <TextField label="状態のコメント" value={v.comment} onChange={(comment) => set({ comment })} />
      <MemoField label="メモ" value={v.memo} onChange={(memo) => set({ memo })} />
      <div className="row">
        <KindField value={v.kind} onChange={(kind) => set({ kind })} />
        <TextField
          label="原価の比率"
          value={v.ratio}
          onChange={(ratio) => set({ ratio })}
          note="変えると、同じ取引の他の個体の原価も変わります"
          numeric
        />
      </div>
    </Form>
  )
}

const Trade = ({ title, trade }: { title: string; trade: UnitTrade | null }) =>
  trade && (
    <>
      <h3>{title}</h3>
      <dl>
        <dt>取引</dt>
        <dd>
          <a href={`#/orders/${trade.id}`}>
            {trade.id} {trade.title ?? 'タイトルなし'}
          </a>
        </dd>
        <dt>取引方法</dt>
        <dd>{trade.dealMethod ?? '不明'}</dd>
        <dt>日付</dt>
        <dd>{day(trade.createdAt)}</dd>
        <dt>金額</dt>
        <dd>{yen(trade.price)}</dd>
        {!trade.isPurchase && (
          <>
            <dt>手数料</dt>
            <dd>{yen(trade.fee)}</dd>
          </>
        )}
        <dt>送料</dt>
        <dd>
          {yen(trade.shippingShare)}
          {trade.buyerPaysShipping && '（買い手の負担）'}
        </dd>
      </dl>
    </>
  )

export const UnitLinks = ({ units }: { units: UnitListItem[] }) => (
  <ul className="links">
    {units.map((u) => (
      <li key={u.id}>
        <a href={`#/units/${u.id}`}>
          {u.id} <UnitName unit={u} />
        </a>{' '}
        <small>
          {yen(u.cost)}・{stateLabel(u)}
        </small>
      </li>
    ))}
  </ul>
)

const SplitForm = ({ unit }: { unit: UnitListItem }) => {
  const [rows, setRows] = useState(() => [newDraft(), newDraft({ skuId: unit.skuId })])
  return (
    <Form
      submit="ばらして登録"
      onSubmit={() => send('POST', `/units/${unit.id}/split`, { children: rows.map(draftToInput) })}
    >
      <p className="muted">
        中身を別々の個体として登録し、この個体の原価を比率で割り振ります。一部だけ取り出すときは、残りの物も1個として登録してください。子を売ったり、さらにばらしたりするまでは、取り消せます。
      </p>
      <UnitRows rows={rows} onChange={setRows} min={2} total={unit.cost} />
    </Form>
  )
}

const CancelSplit = ({ detail }: { detail: UnitDetail }) => {
  const { unit, children } = detail
  const used = children.filter((u) => u.state !== 'held')
  return (
    <details>
      <summary>ばらしを取り消す</summary>
      {used.length > 0 ? (
        <>
          <p className="warn">次の個体は、売ったか、さらにばらしています。先にそちらを取り消してください。</p>
          <UnitLinks units={used} />
        </>
      ) : (
        <Form
          danger
          submit={`${children.length}個の個体を消して、ばらす前に戻す`}
          onSubmit={() => send('DELETE', `/units/${unit.id}/split`, {})}
        >
          <p>次の個体を、状態やメモごと消します。この個体は「手元にある」に戻ります。</p>
          <UnitLinks units={children} />
        </Form>
      )}
    </details>
  )
}

const RemoveUnit = ({ detail }: { detail: UnitDetail }) => {
  const { unit, purchase, siblings } = detail
  if (!purchase || unit.parentUnitId !== null || unit.state !== 'held' || siblings.length === 0) return null
  const remainder = siblings.some((u) => u.kind === 'uninspected' && u.purchaseCostDistributionRatio !== null)
  return (
    <details>
      <summary>この個体を購入から消す</summary>
      <Form
        danger
        submit={`個体${unit.id}を消す`}
        onSubmit={() => send('DELETE', `/units/${unit.id}`, {}, `#/orders/${purchase.id}`)}
      >
        <p>間違えて足した個体を、状態やメモごと消します。購入の取引は残ります。</p>
        <p className={remainder ? 'muted' : 'warn'}>
          {remainder
            ? '原価の比率は、未検品の残りに戻します。他の個体の原価は変わりません'
            : 'この個体の原価の分だけ、同じ購入の他の個体の原価が上がります。売却済みの個体があれば、その売却益も変わります'}
        </p>
      </Form>
    </details>
  )
}

export const UnitDetailPanel = ({ id }: { id: number }) => {
  const { data, error } = useApi<UnitDetail>(`/units/${id}`)
  const unit = data?.unit
  return (
    <aside className="panel">
      <a className="close" href="#/units">
        閉じる
      </a>
      {(!unit || error) && <Loading error={error} />}
      {unit && (
        <>
          <h2>
            {unit.id} <UnitName unit={unit} />
          </h2>
          <dl>
            <dt>手元</dt>
            <dd>{stateLabel(unit)}</dd>
            <dt>分類</dt>
            <dd>{unit.category ?? '不明'}</dd>
            <dt>メーカー</dt>
            <dd>{unit.maker ?? '不明'}</dd>
            <dt>原価</dt>
            <dd>{yen(unit.cost)}</dd>
            {unit.parentUnitId !== null && (
              <>
                <dt>ばらす前</dt>
                <dd>
                  <a href={`#/units/${unit.parentUnitId}`}>{unit.parentUnitId}</a>
                </dd>
              </>
            )}
          </dl>
          {unit.kind === 'normal' && unit.state !== 'sold' && (
            <a className="button primary" href={`#/sell/${unit.id}`}>
              販売を登録
            </a>
          )}
          <h3>編集</h3>
          <EditForm unit={unit} />
          <Trade title="購入" trade={data.purchase} />
          <Trade title="販売" trade={data.sale} />
          {data.children.length > 0 && (
            <>
              <h3>ばらした中身</h3>
              <UnitLinks units={data.children} />
            </>
          )}
          {data.siblings.length > 0 && (
            <details>
              <summary>同じ取引の個体 {data.siblings.length}件</summary>
              <UnitLinks units={data.siblings} />
            </details>
          )}
          {unit.kind === 'normal' && unit.state === 'held' && (
            <details>
              <summary>ばらす</summary>
              <SplitForm unit={unit} />
            </details>
          )}
          {data.children.length > 0 && <CancelSplit detail={data} />}
          <RemoveUnit detail={data} />
        </>
      )}
    </aside>
  )
}
