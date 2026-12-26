// DB の全データをファイルに書き出し、使い捨ての PostgreSQL に戻して元と一致するかまで確かめる。
// Docker が要る。元の DB へは読み取りしか行わない。
import { spawn, spawnSync } from 'node:child_process'
import { createReadStream, createWriteStream, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { config } from 'dotenv'

const IMAGE = 'postgres:18-alpine'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
config({ path: [path.join(root, '.env.local'), path.join(root, '.env')], quiet: true })

// 書き出しは直接の接続で行う（プール経由では pg_dump が動かないことがある）
if (!process.env.DATABASE_URL_UNPOOLED) throw new Error('DATABASE_URL_UNPOOLED が設定されていない')

const dir = process.env.BACKUP_DIR ?? path.join(root, 'data', 'backup')
// 本番の表と、取り込み時点のスプレッドシートの写し（取り込む前は無い）
const SCHEMAS = ['public', 'spreadsheet']
const schemaList = SCHEMAS.map((s) => `'${s}'`).join(', ')
const container = `inventory-backup-${process.pid}`

const docker = (args, input) => {
  const r = spawnSync('docker', args, { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(`docker ${args[0]} が失敗した: ${r.stderr.trim()}`)
  return r.stdout.trim()
}

/** コンテナの中でコマンドを動かし、標準入力・標準出力をファイルにつなぐ */
const dockerStream = async (args, { from, to }) => {
  const child = spawn('docker', args, { stdio: [from ? 'pipe' : 'ignore', to ? 'pipe' : 'ignore', 'pipe'] })
  let stderr = ''
  child.stderr.on('data', (d) => (stderr += d))
  const exit = new Promise((resolve, reject) => child.on('error', reject).on('close', resolve))
  const [code] = await Promise.all([
    exit,
    from && pipeline(createReadStream(from), child.stdin).catch(() => {}),
    to && pipeline(child.stdout, createWriteStream(to)),
  ])
  if (code !== 0) throw new Error(`${args.at(-1)} が失敗した: ${stderr.trim()}`)
}

const sh = (command) => ['exec', container, 'sh', '-c', command]
const SOURCE = '"$DATABASE_URL_UNPOOLED"'
const RESTORED = '-U postgres -d restored'
const psql = (target, sql) =>
  docker(['exec', '-i', container, 'sh', '-c', `psql ${target} -XAt -v ON_ERROR_STOP=1`], sql)

/** 表ごとの件数と中身の要約値、採番の位置 */
const fingerprint = (target) => {
  const tables = psql(target, `select schemaname || '.' || tablename from pg_tables where schemaname in (${schemaList}) order by (schemaname || '.' || tablename) collate "C"`)
  const lines = tables.split('\n').filter(Boolean).map((t) => {
    const name = t.split('.').map((part) => `"${part}"`).join('.')
    return `select '${t}', count(*), md5(coalesce(string_agg(t::text, E'\\n' order by t::text collate "C"), '')) from ${name} t;`
  })
  lines.push(`select 'seq:' || sequencename, coalesce(last_value, 0), '' from pg_sequences where schemaname in (${schemaList}) order by sequencename collate "C";`)
  return psql(target, lines.join('\n')).split('\n').filter(Boolean)
}

const stamp = new Date().toLocaleString('sv-SE').replace(' ', '_').replaceAll(':', '')
const file = path.join(dir, `inventory_${stamp}.dump`)
const partial = `${file}.partial`

mkdirSync(dir, { recursive: true })
try {
  // 接続文字列はコマンドの引数に出さず、環境変数の名前だけを渡す
  docker(['run', '-d', '--rm', '--name', container, '-e', 'DATABASE_URL_UNPOOLED', '-e', 'PGTZ=UTC',
    '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', '-e', 'POSTGRES_DB=restored', IMAGE])

  const before = fingerprint(SOURCE)
  if (!before.some((l) => !l.startsWith('seq:'))) throw new Error('元の DB に表が無い')
  await dockerStream(sh(`pg_dump ${SOURCE} --format=custom ${SCHEMAS.map((s) => `--schema=${s}`).join(' ')} --no-owner --no-acl`), { to: partial })
  const after = fingerprint(SOURCE)
  if (before.join('\n') !== after.join('\n')) throw new Error('書き出しの間に元のデータが変わった。もう一度流す')

  // 初期化の途中で一度起動し直すので、TCP で受け付けるまで待つ
  docker(sh('for i in $(seq 1 60); do pg_isready -q -h 127.0.0.1 -U postgres && exit 0; sleep 0.5; done; exit 1'))
  await dockerStream(['exec', '-i', container, 'sh', '-c',
    `pg_restore ${RESTORED} --clean --if-exists --no-owner --no-acl --exit-on-error`], { from: partial })
  const restored = fingerprint(RESTORED)
  if (before.join('\n') !== restored.join('\n')) throw new Error('戻した内容が元と一致しない')

  renameSync(partial, file)
  for (const line of before.filter((l) => !l.startsWith('seq:'))) {
    const [table, count] = line.split('|')
    console.log(`${table}: ${count}件`)
  }
  console.log(`使い捨ての DB に戻し、元と一致することを確認した`)
  console.log(`${file}（${(statSync(file).size / 1024).toFixed(1)} KB）`)
} catch (e) {
  rmSync(partial, { force: true })
  console.error(`バックアップに失敗した: ${e.message}`)
  process.exitCode = 1
} finally {
  spawnSync('docker', ['rm', '-f', container], { stdio: 'ignore' })
}
