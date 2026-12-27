// 使い捨ての PostgreSQL を Docker で起動し、マイグレーションを流してから、DB が要るテストだけを流す。
// .env の接続先（実際のデータ）は使わない。
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const container = `inventory-test-${process.pid}`

const run = (command, args, options = {}) => {
  const r = spawnSync(command, args, { cwd: root, encoding: 'utf8', ...options })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(`${command} ${args[0]} が失敗した${r.stderr ? `: ${r.stderr.trim()}` : ''}`)
  return r.stdout?.trim() ?? ''
}

try {
  run('docker', ['run', '-d', '--rm', '--name', container, '-p', '127.0.0.1::5432', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:18-alpine'])
  // 初期化の途中で一度起動し直すので、TCP で受け付けるまで待つ
  run('docker', ['exec', container, 'sh', '-c', 'for i in $(seq 1 60); do pg_isready -q -h 127.0.0.1 -U postgres && exit 0; sleep 0.5; done; exit 1'])
  const port = run('docker', ['port', container, '5432/tcp']).split('\n')[0].split(':').at(-1)
  const url = `postgresql://postgres@127.0.0.1:${port}/postgres`
  const env = { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url, TEST_DB: '1' }
  delete env.OWNER_ID
  run(process.execPath, [path.join(root, 'node_modules', 'prisma', 'build', 'index.js'), 'migrate', 'deploy'], { env })
  run(process.execPath, [path.join(root, 'scripts', 'run-vitest.mjs'), '.db.test.ts', ...process.argv.slice(2)], { env, stdio: 'inherit' })
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
} finally {
  spawnSync('docker', ['rm', '-f', container], { stdio: 'ignore' })
}
