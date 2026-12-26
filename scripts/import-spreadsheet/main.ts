// スプレッドシートを DB に取り込む（一度だけ使う）。
//   npm run import -- --owner <持ち主の名前>            試すだけ。最後に取り消す
//   npm run import -- --owner <持ち主の名前> --commit   確定する
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { config } from 'dotenv'
import pg from 'pg'
import { convert } from './convert'
import { readSpreadsheet, type RawSheet } from './read'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
config({ path: [path.join(root, '.env.local'), path.join(root, '.env')], quiet: true })

const { values: args } = parseArgs({
  options: {
    file: { type: 'string', default: path.join(root, 'data', 'ヲタグッズ管理.xlsx') },
    owner: { type: 'string' },
    commit: { type: 'boolean', default: false },
  },
})
if (!args.owner) throw new Error('--owner に持ち主の名前を指定する')
if (!process.env.DATABASE_URL_UNPOOLED) throw new Error('DATABASE_URL_UNPOOLED が設定されていない')

const OWNER_ID = 1
const TARGETS = ['categories', 'deal_methods', 'shippings', 'orders', 'units', 'order_items'] as const
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`

const sheets = await readSpreadsheet(args.file)
const converted = convert(sheets, OWNER_ID)

const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED })
await client.connect()

const count = async (table: string) =>
  Number((await client.query<{ n: string }>(`select count(*) as n from ${table}`)).rows[0]?.n)

/** 型も制約もかけない写し。消さずに残し、取り込み時点の値を後から確かめられるようにする */
const copySheet = async (sheet: RawSheet) => {
  const table = `spreadsheet.${quote(sheet.name)}`
  const columns = sheet.columns.map((c) => `${quote(c)} text`).join(', ')
  await client.query(`create table ${table} (row_number integer primary key, ${columns})`)
  const rows = sheet.rows.map((r) => ({ row_number: r.rowNumber, ...r.values }))
  await client.query(
    `insert into ${table} select * from json_to_recordset($1::json) as r(row_number integer, ${columns})`,
    [JSON.stringify(rows)],
  )
  if ((await count(table)) !== rows.length) throw new Error(`${sheet.name} の写しの件数が合わない`)
  console.log(`写し ${sheet.name}: ${rows.length}行`)
}

const insert = async (table: (typeof TARGETS)[number]) => {
  const rows = converted[table]
  const columns = Object.keys(rows[0] ?? {}).map(quote).join(', ')
  await client.query(
    `insert into public.${table} (${columns}) select ${columns} from json_populate_recordset(null::public.${table}, $1::json)`,
    [JSON.stringify(rows)],
  )
  if ((await count(`public.${table}`)) !== rows.length) throw new Error(`${table} の件数が合わない`)
  console.log(`取り込み ${table}: ${rows.length}行`)
}

/** 本番の表の値を、写しと突き合わせる。1行でも違えば止める */
const compare = async () => {
  const checks: [string, string][] = [
    ['取引', `select o.id from public.orders o join spreadsheet.orders s on s.id = o.id::text
      where (o.is_purchase, o.shipping_id, o.deal_method_id, o.title, o.price, o.shipping_fee_distribution_ratio)
        is distinct from (s."is-purchase"::boolean, s."shipping-id"::integer, s."deal-method-id"::integer, s.title, s.price::numeric, s."shipping-fee-distribution-ratio"::numeric)
        or o.created_at is distinct from (s."created-at"::timestamp at time zone 'Asia/Tokyo')
        or o.fee is distinct from (case when o.is_purchase then 0 else s."システム利用料"::integer end)`],
    ['外部注文番号', `select o.id from public.orders o left join spreadsheet.order_id_other_platform_order_id s on s."order-id" = o.id::text
      where o.external_order_number is distinct from s."other-platform-order-id"`],
    ['配送', `select p.id from public.shippings p join spreadsheet.shippings s on s.id = p.id::text
      where (p.price, p.memo) is distinct from (s.price::integer, s.memo)`],
    ['個体', `select u.id from public.units u join spreadsheet.items s on s.id = u.id::text
      where (u.status_rank, u.status_comment, u.can_sell, u.is_labeled, u.purchase_cost_distribution_ratio, u.memo)
        is distinct from (s."status-rank"::integer, s."status-comment", s."can-sell"::boolean, s."is-labeled"::boolean, s."purchase-cost-distribution-ratio"::numeric, s.memo)`],
    ['取引と個体の対応', `select i.id from public.order_items i join spreadsheet.order_item s on s.id = i.id::text
      where i.order_id::text is distinct from s."order-id" or (s."item-id" is not null and i.unit_id::text is distinct from s."item-id")`],
  ]
  for (const [name, sql] of checks) {
    const { rowCount } = await client.query(sql)
    if (rowCount !== 0) throw new Error(`${name}が写しと一致しない: ${rowCount}行`)
    console.log(`照合 ${name}: 一致`)
  }
}

try {
  await client.query('begin')
  for (const table of ['users', ...TARGETS]) {
    if ((await count(`public.${table}`)) > 0) throw new Error(`${table} が空ではない。取り込みは一度だけ行う`)
  }
  await client.query('create schema spreadsheet')
  for (const sheet of Object.values(sheets)) await copySheet(sheet)

  await client.query('insert into public.users (id, name) values ($1, $2)', [OWNER_ID, args.owner])
  for (const table of TARGETS) await insert(table)
  await compare()

  // 番号を直接入れたので、次の採番を最大の番号の続きにする。setval と違い、取り消せる
  for (const table of ['users', ...TARGETS]) {
    const { rows } = await client.query<{ next: number }>(`select coalesce(max(id), 0) + 1 as next from public.${table}`)
    await client.query(`alter sequence public.${table}_id_seq restart with ${Number(rows[0]?.next)}`)
  }

  await client.query(args.commit ? 'commit' : 'rollback')
  console.log(args.commit ? '確定した' : '試しただけなので取り消した。確定するには --commit を付ける')
} catch (e) {
  await client.query('rollback')
  throw e
} finally {
  await client.end()
}
