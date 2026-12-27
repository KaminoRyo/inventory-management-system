export type WishStatus = 'buy' | 'hold' | 'reserved' | 'skip'

export type Wish = {
  id: number
  skuId: number | null
  /** 空は「まだ振り分けていない」 */
  status: WishStatus | null
  title: string
  maker: string | null
  shop: string | null
  url: string | null
  price: number | null
  /** 発売予定の月（YYYY-MM） */
  releaseMonth: string | null
  memo: string | null
  addedAt: string
}

// どのページかに関わらない、広告と流入元の計測用の印
const TRACKING = /^(utm_.+|_buyer|admage_vernet_xuid|a8|affid|dmmref|gclid|fbclid)$/

/** 計測用の印を除く。同じページを、別のURLとして二重に登録しないため */
export const wishCleanUrl = (url: string): string => {
  const u = new URL(url)
  // t は _buyer と組で付く時刻。単独の t はページの指定かもしれないので残す
  const timed = u.searchParams.has('_buyer')
  const drop = [...u.searchParams.keys()].filter((k) => TRACKING.test(k) || (timed && k === 't'))
  // 消すものが無ければ、書き方（エンコードなど）を変えずにそのまま返す
  if (drop.length === 0) return url
  for (const k of drop) u.searchParams.delete(k)
  return u.toString()
}
