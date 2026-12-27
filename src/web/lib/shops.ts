import type { Sku } from '../../server/domains/sku/logic'

type Shop = { name: string; by: 'jan' | 'name'; url: (word: string) => string }

/** by: 個人の出品にはJANが書かれないので、名前で探す */
const SHOPS: Shop[] = [
  { name: 'あみあみ', by: 'jan', url: (w) => `https://slist.amiami.jp/top/search/list?s_keywords=${w}` },
  { name: 'ホビーサーチ', by: 'jan', url: (w) => `https://www.1999.co.jp/search?searchkey=${w}` },
  { name: '駿河屋', by: 'jan', url: (w) => `https://www.suruga-ya.jp/search?search_word=${w}` },
  { name: 'Yahoo!ショッピング', by: 'jan', url: (w) => `https://shopping.yahoo.co.jp/search?p=${w}` },
  { name: '楽天市場', by: 'jan', url: (w) => `https://search.rakuten.co.jp/search/mall/${w}/` },
  { name: 'Amazon', by: 'jan', url: (w) => `https://www.amazon.co.jp/s?k=${w}` },
  { name: 'Yahoo!オークション', by: 'name', url: (w) => `https://auctions.yahoo.co.jp/search/search?p=${w}` },
  { name: 'メルカリ', by: 'name', url: (w) => `https://jp.mercari.com/search?keyword=${w}` },
]

/** 名前で探すとき、記号と縮尺は一致を妨げるので除く */
const nameWord = (name: string) =>
  name
    .replace(/\d+\/\d+(\.\d+)?/g, ' ')
    .replace(/[^\p{L}\p{N}ー]+/gu, ' ')
    .trim()

export const shopSearches = (sku: Pick<Sku, 'name' | 'jan'>) =>
  SHOPS.map((shop) => {
    const byJan = shop.by === 'jan' && sku.jan !== null
    return {
      name: shop.name,
      byJan,
      url: shop.url(encodeURIComponent(byJan && sku.jan !== null ? sku.jan : nameWord(sku.name))),
    }
  })
