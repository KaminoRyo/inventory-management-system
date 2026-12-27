// データの検査。DB へは読み取りしか行わない。
//   npm run check:data                          控えと比べ、新しく出た問題と件数の増減だけを出す
//   npm run check:data -- --save                今の結果を控えにする（確認が済んだ問題を、次から出さない）
//   npm run check:data -- --list <検査の名前>   名前にその言葉を含む検査の、全部の行の番号を出す
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { config } from 'dotenv'
import pg from 'pg'
import { runChecks, type Data } from './checks'
import { report, toSnapshot, type Snapshot } from './report'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
config({ path: [path.join(root, '.env.local'), path.join(root, '.env')], quiet: true })
if (!process.env.DATABASE_URL_UNPOOLED) throw new Error('DATABASE_URL_UNPOOLED が設定されていない')

const { values: args } = parseArgs({
  options: { save: { type: 'boolean', default: false }, list: { type: 'string' } },
})
// 実際のデータの番号を含むので、コミットしない data/ に置く
const file = path.join(root, 'data', 'check', 'last.json')

// numeric は文字列で返るので数にする。ここで見るのは比率の合計と大小だけ
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number)
const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED })
await client.connect()

const TABLES = ['orders', 'units', 'order_items', 'shippings', 'skus', 'categories', 'deal_methods'] as const
const load = async () => {
  const data: Record<string, unknown[]> = {}
  // 途中で書き換わっても、すべての表を同じ時点で読む
  await client.query('begin transaction isolation level repeatable read read only')
  for (const table of TABLES) data[table] = (await client.query(`select * from public.${table} order by id`)).rows
  await client.query('rollback')
  return data as Data
}

try {
  const findings = runChecks(await load())
  const previous = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Snapshot) : null

  if (args.list !== undefined) {
    const word = args.list
    const hits = findings.filter((f) => f.name.includes(word))
    if (hits.length === 0) throw new Error(`「${word}」を含む検査が無い`)
    for (const f of hits) console.log(`${f.name}: ${f.ids.length}件\n  ${f.ids.join('、')}`)
  } else {
    console.log(previous ? `控え（${previous.savedAt}）との違い` : '控えが無いので、全部の件数を出す')
    console.log(report(findings, previous).join('\n'))
  }

  if (args.save) {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(toSnapshot(findings, new Date().toLocaleString('sv-SE')), null, 2))
    console.log('今の結果を控えにした')
  }
} finally {
  await client.end()
}
