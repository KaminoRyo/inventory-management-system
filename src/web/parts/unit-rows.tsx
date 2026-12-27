import type { UnitKind } from '../../server/domains/unit/logic'
import { fromNumber, fromText, yen } from '../lib/format'
import { Field, TextField } from './common'
import { SkuPicker } from './sku-picker'

export type UnitDraft = {
  key: number
  skuId: number | null
  kind: UnitKind
  ratio: string
  rank: string
  comment: string
  memo: string
}

let next = 0
export const newDraft = (over: Partial<UnitDraft> = {}): UnitDraft => ({
  key: next++,
  skuId: null,
  kind: 'normal',
  ratio: '1',
  rank: '',
  comment: '',
  memo: '',
  ...over,
})

export const draftToInput = (d: UnitDraft) => ({
  skuId: d.skuId,
  kind: d.kind,
  purchaseCostDistributionRatio: fromNumber(d.ratio),
  statusRank: fromNumber(d.rank),
  statusComment: fromText(d.comment),
  memo: fromText(d.memo),
})

export const RankField = (props: { value: string; onChange: (value: string) => void }) => (
  <Field label="状態">
    <select value={props.value} onChange={(e) => props.onChange(e.target.value)}>
      <option value="">未入力</option>
      {[5, 4, 3, 2, 1].map((r) => (
        <option key={r} value={r}>
          {r}
          {r === 5 ? '（最も良い）' : ''}
        </option>
      ))}
    </select>
  </Field>
)

export const KindField = (props: { value: UnitKind; onChange: (value: UnitKind) => void }) => (
  <Field label="行の種類">
    <select value={props.value} onChange={(e) => props.onChange(e.target.value as UnitKind)}>
      <option value="normal">通常</option>
      <option value="uninspected">未検品の残り</option>
      <option value="unmanaged">管理対象外</option>
    </select>
  </Field>
)

/** 登録する個体の行。total を渡すと、比率から求めた原価を出す */
export const UnitRows = (props: {
  rows: UnitDraft[]
  onChange: (rows: UnitDraft[]) => void
  min: number
  total?: number | null
}) => {
  const update = (key: number, over: Partial<UnitDraft>) =>
    props.onChange(props.rows.map((r) => (r.key === key ? { ...r, ...over } : r)))
  const sum = props.rows.reduce((a, r) => a + (fromNumber(r.ratio) ?? 0), 0)
  return (
    <>
      {props.rows.map((r, i) => (
        <fieldset key={r.key}>
          <legend>{i + 1}個目</legend>
          <SkuPicker value={r.skuId} onChange={(skuId) => update(r.key, { skuId })} />
          <div className="row">
            <KindField value={r.kind} onChange={(kind) => update(r.key, { kind })} />
            <RankField value={r.rank} onChange={(rank) => update(r.key, { rank })} />
            <TextField label="原価の比率" value={r.ratio} onChange={(ratio) => update(r.key, { ratio })} required numeric />
          </div>
          <TextField label="状態のコメント" value={r.comment} onChange={(comment) => update(r.key, { comment })} />
          <TextField label="メモ" value={r.memo} onChange={(memo) => update(r.key, { memo })} />
          <div className="row">
            {props.total !== undefined && (
              <span>
                原価 {yen(props.total === null || !sum ? null : (props.total * (fromNumber(r.ratio) ?? 0)) / sum)}
              </span>
            )}
            {props.rows.length > props.min && (
              <button type="button" onClick={() => props.onChange(props.rows.filter((x) => x.key !== r.key))}>
                この行を消す
              </button>
            )}
          </div>
        </fieldset>
      ))}
      <button type="button" onClick={() => props.onChange([...props.rows, newDraft()])}>
        個体の行を足す
      </button>
    </>
  )
}
