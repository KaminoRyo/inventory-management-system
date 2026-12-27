import { wishCleanUrl } from '../../src/server/domains/wish/logic'

export type WishRow = {
  title: string
  url: string | null
  shop: string | null
  maker: string | null
  release_month: string | null
  status: 'reserved' | null
  added_at: string | null
}

type BookmarkNode = { type?: string; name?: string; url?: string; date_added?: string; children?: BookmarkNode[] }

// Chrome の日時は、1601年からのマイクロ秒
const CHROME_EPOCH = 11_644_473_600_000

/** ブックマークのフォルダを、下の階層も含めて行にする。同じURLは最初の1件だけにする */
export const convertBookmarks = (root: BookmarkNode): WishRow[] => {
  const rows = new Map<string, WishRow>()
  const visit = (n: BookmarkNode) => {
    if (n.url && /^https?:/.test(n.url)) {
      const url = wishCleanUrl(n.url)
      if (!rows.has(url)) {
        rows.set(url, {
          title: n.name?.trim() || url,
          url,
          shop: null,
          maker: null,
          release_month: null,
          status: null,
          added_at: n.date_added ? new Date(Number(n.date_added) / 1000 - CHROME_EPOCH).toISOString() : null,
        })
      }
    }
    n.children?.forEach(visit)
  }
  visit(root)
  return [...rows.values()]
}

/** 予約済みの表（発売予定・購入先・メーカー・商品名）を行にする */
export const convertReserved = (markdown: string): WishRow[] => {
  const table = markdown
    .split(/\r?\n/)
    .filter((l) => l.trim().startsWith('|'))
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
  const header = table.shift()
  if (header?.join() !== '発売予定,購入先,メーカー,商品名') throw new Error('予約済みの表の列が想定と違う')
  return table
    .filter((cells) => !cells.every((c) => /^:?-+:?$/.test(c)))
    .map((cells) => {
      const [release = '', shop, maker, title] = cells
      const month = release.match(/^(\d{4})年(\d{1,2})月$/)
      if (cells.length !== 4 || !title) throw new Error('予約済みの表に、列の数が違う行か、商品名の無い行がある')
      if (release !== '' && !month) throw new Error(`発売予定を読み取れない: ${release}`)
      return {
        title,
        url: null,
        shop: shop || null,
        maker: maker || null,
        release_month: month ? `${month[1]}-${month[2]?.padStart(2, '0')}` : null,
        status: 'reserved',
        added_at: null,
      }
    })
}
