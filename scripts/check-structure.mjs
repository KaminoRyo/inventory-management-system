// Kaachan で src/server/ の構造を検査する。
// 先送りにした指摘（DEFERRED）は件数だけ出し、それ以外の指摘が1件でもあれば失敗にする。
// 先送りの内容と理由は docs/issues.md。--all を付けると、先送りの分も全文を出す。
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyze, DEFAULT_DOMAIN_THRESHOLDS } from 'kaachan'

const DEFERRED = [
  ['logic-size-warning', 'domains/sku/logic.ts'],
  ['logic-size-warning', 'domains/order/logic.ts'],
  ['logic-size-warning', 'domains/unit/logic.ts'],
  ['logic-size-hint', 'domains/unit/logic.ts'],
  ['workflow-size-hint', 'domains/unit/workflow.ts'],
]

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'server')
const result = await analyze({
  rootDir,
  disabledRules: [],
  enabledRules: [],
  // kaachan のコマンドの既定値と同じ
  thresholds: { hintLines: 300, hintFunctions: 10, warningLines: 500, errorLogicFolderLines: 300 },
  domainThresholds: DEFAULT_DOMAIN_THRESHOLDS,
})
if (!result.ok) throw new Error(result.error)

const relative = (d) => path.relative(rootDir, path.resolve(rootDir, d.location.filePath)).replaceAll('\\', '/')
const isDeferred = (d) => DEFERRED.some(([rule, file]) => d.ruleId === rule && relative(d) === file)
const { diagnostics, level } = result.value
const open = diagnostics.filter((d) => !isDeferred(d))
const deferred = diagnostics.filter(isDeferred)

for (const d of process.argv.includes('--all') ? diagnostics : open) {
  console.log(`${d.severity} [${d.ruleId}] ${relative(d)}: ${d.message}`)
}
console.log(`Lv${level}。指摘 ${open.length}件、先送り ${deferred.length}件`)
for (const [rule, file] of DEFERRED) {
  if (!deferred.some((d) => d.ruleId === rule && relative(d) === file)) {
    console.log(`もう出ていない先送り: ${rule} ${file}（一覧から外せる）`)
  }
}
if (open.length > 0) process.exitCode = 1
