/**
 * 販売手数料の初期値（設計 4.3節）。実際に引かれた額が違えば、入力欄で直す。
 * 料率が分からない取引方法は null
 */
export const estimateFee = (dealMethod: string, price: number): number | null => {
  if (/オークション|ヤフオク/.test(dealMethod)) {
    const base = Math.round((price * 8) / 100)
    return base + Math.floor(base / 10)
  }
  if (/メルカリ|ラクマ/.test(dealMethod)) return Math.floor(price / 10)
  return null
}

/** 販売の送料を買い手が別に払うかの初期値。分からない取引方法は null にし、登録する人が選ぶ */
export const estimateBuyerPaysShipping = (dealMethod: string): boolean | null => {
  if (/オークション|ヤフオク/.test(dealMethod)) return true
  return /メルカリ|ラクマ/.test(dealMethod) ? false : null
}
