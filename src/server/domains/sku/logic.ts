export type Category = { id: number; name: string }

/** 寸法は梱包の cm、重量は g。空は「測っていない」 */
export type Sku = {
  id: number
  categoryId: number | null
  name: string
  maker: string | null
  jan: string | null
  width: number | null
  depth: number | null
  height: number | null
  weight: number | null
}

/** 全角の数字と、区切りのハイフン・空白をならす。数字以外が残れば、検査で落ちる */
export const skuNormalizeJan = (text: string): string => text.normalize('NFKC').replace(/[\s\-‐‑–—ー]/g, '')

/** 8桁か13桁で、末尾の検査用の数字が合うか。1桁の打ち間違いは必ず見つかる */
export const skuHasValidJan = (jan: string): boolean => {
  if (!/^(\d{8}|\d{13})$/.test(jan)) return false
  const digits = [...jan].map(Number).reverse()
  return digits.reduce((sum, d, i) => sum + d * (i % 2 === 0 ? 1 : 3), 0) % 10 === 0
}

export type SkuCatalog = { skus: Sku[]; categories: Category[] }

/** 前後の空白と大文字小文字の違いだけの名前を、同じ分類とみなす */
export const skuHasCategoryNamed = (categories: Category[], name: string): boolean => {
  const key = name.trim().toLowerCase()
  return categories.some((c) => c.name.trim().toLowerCase() === key)
}
