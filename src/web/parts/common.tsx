import { type FormEvent, type ReactNode, useState } from 'react'

export const Field = ({ label, note, children }: { label: string; note?: string; children: ReactNode }) => (
  <label className="field">
    <span>{label}</span>
    {children}
    {note && <small>{note}</small>}
  </label>
)

export const TextField = (props: {
  label: string
  value: string
  onChange: (value: string) => void
  note?: string
  type?: string
  required?: boolean
  numeric?: boolean
}) => (
  <Field label={props.label} {...(props.note ? { note: props.note } : {})}>
    <input
      type={props.type ?? 'text'}
      value={props.value}
      required={props.required}
      inputMode={props.numeric ? 'decimal' : undefined}
      pattern={props.numeric ? '[0-9０-９,，.．]*' : undefined}
      title={props.numeric ? '数字で入力する。分からなければ空にする' : undefined}
      onChange={(e) => props.onChange(e.target.value)}
    />
  </Field>
)

export const MemoField = (props: { label: string; value: string; onChange: (value: string) => void }) => (
  <Field label={props.label}>
    <textarea rows={3} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
  </Field>
)

/** はい・いいえ・未入力の3つから選ぶ */
export const YesNoField = (props: {
  label: string
  value: boolean | null
  onChange: (value: boolean | null) => void
}) => (
  <Field label={props.label}>
    <select
      value={props.value === null ? '' : String(props.value)}
      onChange={(e) => props.onChange(e.target.value === '' ? null : e.target.value === 'true')}
    >
      <option value="">未入力</option>
      <option value="true">はい</option>
      <option value="false">いいえ</option>
    </select>
  </Field>
)

/** 販売の送料をどちらが負担したか */
export const PayerField = (props: {
  value: boolean | null
  onChange: (value: boolean | null) => void
  required?: boolean
}) => (
  <Field label="送料の負担" note="買い手の負担なら、売却益から送料を引きません">
    <select
      value={props.value === null ? '' : String(props.value)}
      required={props.required}
      onChange={(e) => props.onChange(e.target.value === '' ? null : e.target.value === 'true')}
    >
      <option value="">{props.required ? '選んでください' : '不明'}</option>
      <option value="true">買い手（代金とは別に払った）</option>
      <option value="false">売り手（代金に含む）</option>
    </select>
  </Field>
)

/** 送信中は押せなくし、失敗したら理由を出す */
export const Form = (props: {
  submit: string
  onSubmit: () => Promise<unknown>
  children: ReactNode
  danger?: boolean
}) => {
  const [state, setState] = useState<{ busy: boolean; error?: string; done?: boolean }>({ busy: false })
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (state.busy) return
    setState({ busy: true })
    try {
      await props.onSubmit()
      setState({ busy: false, done: true })
    } catch (error) {
      setState({ busy: false, error: (error as Error).message })
    }
  }
  return (
    <form onSubmit={submit} onChange={() => state.done && setState({ busy: false })}>
      {props.children}
      <div className="actions">
        <button type="submit" className={props.danger ? 'danger' : 'primary'} disabled={state.busy}>
          {state.busy ? (props.danger ? '取り消しています…' : '保存しています…') : props.submit}
        </button>
        {state.done && !props.danger && <output>保存しました</output>}
        {state.error && <p role="alert">{state.error}</p>}
      </div>
    </form>
  )
}

export const Loading = ({ error }: { error?: string | undefined }) =>
  error ? <p role="alert">{error}</p> : <p className="muted">読み込んでいます…</p>

const STEP = 200

/** 多い行を少しずつ出す。resetKey が変わると先頭に戻る */
export const useVisible = <T,>(rows: T[], resetKey: string) => {
  const [state, setState] = useState({ key: resetKey, count: STEP })
  const count = state.key === resetKey ? state.count : STEP
  const more =
    rows.length > count ? (
      <button type="button" className="more" onClick={() => setState({ key: resetKey, count: count + STEP })}>
        続きを表示（残り {(rows.length - count).toLocaleString()}件）
      </button>
    ) : null
  return { visible: rows.slice(0, count), more }
}
