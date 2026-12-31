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

/** isShop: 商品を売っているか。空は「分からない」 */
export type Site = { id: number; name: string; host: string; isShop: boolean | null }
/** isOfficial: その品目のメーカー自身のページか。空は「分からない」 */
export type ProductPage = {
  id: number
  skuId: number
  siteId: number
  url: string
  isOfficial: boolean | null
  memo: string | null
}
export type ProductPageList = { sites: Site[]; pages: ProductPage[] }

const TRACKING = /^(utm_.*|gclid|fbclid|yclid|srsltid|sc_[ei]|a8|ismodesmartphone)$/i

/** 計測用の値とページ内の位置を除き、同じページを同じ URL にする。http・https 以外は null */
export const skuNormalizePageUrl = (text: string): string | null => {
  if (!URL.canParse(text.trim())) return null
  const url = new URL(text.trim())
  if (!['http:', 'https:'].includes(url.protocol) || url.username !== '' || url.password !== '') return null
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key)
  url.hash = ''
  return url.href
}

export const skuSiteHostOf = (url: string): string => new URL(url).host.replace(/^www\./, '')

export type SkuCatalog = { skus: Sku[]; categories: Category[] }

/** 前後の空白と大文字小文字の違いだけの名前を、同じ分類とみなす */
export const skuHasCategoryNamed = (categories: Category[], name: string): boolean => {
  const key = name.trim().toLowerCase()
  return categories.some((c) => c.name.trim().toLowerCase() === key)
}
