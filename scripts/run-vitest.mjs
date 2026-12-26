// Windows の VS Code から起動するとカレントディレクトリのドライブ文字が小文字（c:）になり、
// Vitest が起動に失敗する。大文字に直したパスで子プロセスとして起動する。
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const upperDrive = (p) => p.replace(/^[a-z]:/, (drive) => drive.toUpperCase())

const root = upperDrive(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const vitest = path.join(root, 'node_modules', 'vitest', 'vitest.mjs')
const args = process.argv.slice(2)

const result = spawnSync(process.execPath, [vitest, ...(args[0] === 'watch' ? args : ['run', ...args])], {
  cwd: root,
  stdio: 'inherit',
})
if (result.error) throw result.error
process.exit(result.status ?? 1)
