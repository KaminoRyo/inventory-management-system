export const yen = (value: number | null): string =>
  value === null ? '不明' : `${Math.round(value).toLocaleString('ja-JP')}円`

const jst = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tokyo',
  dateStyle: 'short',
  timeStyle: 'short',
})

/** 日本時間の YYYY-MM-DD */
export const day = (iso: string | null): string => (iso === null ? '不明' : jst.format(new Date(iso)).slice(0, 10))

/** 日時の入力欄の値（日本時間）と ISO 8601 を行き来する */
export const toInputTime = (iso: string | null): string =>
  iso === null ? '' : jst.format(new Date(iso)).replace(' ', 'T')
export const fromInputTime = (value: string): string | null => (value === '' ? null : `${value}:00+09:00`)

export const toText = (value: string | number | null): string => (value === null ? '' : String(value))
export const fromText = (value: string): string | null => (value.trim() === '' ? null : value.trim())
/** 空なら null。数字でなければ NaN を返し、サーバーに送る前に止める */
export const fromNumber = (value: string): number | null => {
  const text = value.normalize('NFKC').replaceAll(',', '').trim()
  return text === '' ? null : Number(text)
}

/** 検索用。全角と半角、大文字と小文字、空白の違いを無くす */
export const searchKey = (value: string): string => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
