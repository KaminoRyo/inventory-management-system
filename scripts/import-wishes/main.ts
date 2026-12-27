// ブックマークと予約済みの表を、気になるリスト（wishes）に取り込む。もう入っている行は飛ばすので、何度流してもよい。
//   npm run import:wishes -- --bookmarks <JSON> --reserved <md>            試すだけ。最後に取り消す
//   npm run import:wishes -- --bookmarks <JSON> --reserved <md> --commit   確定する
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { config } from 'dotenv'
import pg from 'pg'
import { convertBookmarks, convertReserved, type WishRow } from './convert'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
config({ path: [path.join(root, '.env.local'), path.join(root, '.env')], quiet: true })

const { values: args } = parseArgs({
  options: {
    bookmarks: { type: 'string' },
    reserved: { type: 'string' },
    owner: { type: 'string', default: '1' },
    commit: { type: 'boolean', default: false },
  },
})
if (!args.bookmarks && !args.reserved) throw new Error('--bookmarks か --reserved で、取り込むファイルを指定する')
if (!process.env.DATABASE_URL_UNPOOLED) throw new Error('DATABASE_URL_UNPOOLED が設定されていない')
const ownerId = Number(args.owner)

const sources: [string, WishRow[]][] = []
if (args.bookmarks) sources.push(['ブックマーク', convertBookmarks(JSON.parse(readFileSync(args.bookmarks, 'utf8')))])
if (args.reserved) sources.push(['予約済みの表', convertReserved(readFileSync(args.reserved, 'utf8'))])

const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED })
await client.connect()
try {
  await client.query('begin')
  for (const [name, rows] of sources) {
    // URLのある行はURLで、無い行は商品名と購入先で、取り込み済みかを見分ける
    const { rowCount } = await client.query(
      `insert into wishes (owner_id, title, url, shop, maker, release_month, status, added_at)
       select $1, r.title, r.url, r.shop, r.maker, r.release_month, r.status, coalesce(r.added_at, now())
       from json_populate_recordset(null::wishes, $2::json) r
       where r.url is not null or not exists (
         select 1 from wishes w
         where w.owner_id = $1 and w.url is null and w.title = r.title and w.shop is not distinct from r.shop)
       on conflict (owner_id, url) do nothing`,
      [ownerId, JSON.stringify(rows)],
    )
    console.log(`${name}: ${rows.length}件のうち ${rowCount}件を追加、${rows.length - (rowCount ?? 0)}件は取り込み済み`)
  }
  await client.query(args.commit ? 'commit' : 'rollback')
  console.log(args.commit ? '確定した' : '試しただけなので取り消した。確定するには --commit を付ける')
} catch (e) {
  await client.query('rollback')
  throw e
} finally {
  await client.end()
}
