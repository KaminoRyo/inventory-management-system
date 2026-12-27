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

export type SkuCatalog = { skus: Sku[]; categories: Category[] }

/** 前後の空白と大文字小文字の違いだけの名前を、同じ分類とみなす */
export const skuHasCategoryNamed = (categories: Category[], name: string): boolean => {
  const key = name.trim().toLowerCase()
  return categories.some((c) => c.name.trim().toLowerCase() === key)
}
