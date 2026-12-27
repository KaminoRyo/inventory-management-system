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

/** 販売の送料を買い手が別に払うか。サーバー側の orderBuyerPaysShipping と同じ見分け方にする */
export const buyerPaysShipping = (dealMethod: string): boolean => /オークション|ヤフオク/.test(dealMethod)
