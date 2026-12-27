import { GROUPS, type Finding } from './checks'

/** 控え。検査の名前ごとに、問題のある行の番号だけを持つ */
export type Snapshot = { savedAt: string; findings: Record<string, string[]> }

export const toSnapshot = (findings: Finding[], savedAt: string): Snapshot => ({
  savedAt,
  findings: Object.fromEntries(findings.map((f) => [f.name, f.ids])),
})

/** 控えが無ければ全件数を、あれば新しく出た問題と解消した件数だけを文にする */
export const report = (findings: Finding[], previous: Snapshot | null): string[] => {
  const lines: string[] = []
  for (const group of GROUPS) {
    const body: string[] = []
    for (const { name, ids } of findings.filter((f) => f.group === group)) {
      if (!previous) {
        if (ids.length > 0) body.push(`  ${name}: ${ids.length}件`)
        continue
      }
      const before = new Set(previous.findings[name] ?? [])
      const added = ids.filter((id) => !before.has(id))
      const solved = before.size - (ids.length - added.length)
      if (added.length === 0 && solved === 0) continue
      body.push(`  ${name}: ${before.size}件 → ${ids.length}件（新しく ${added.length}、解消 ${solved}）`)
      if (added.length > 0) body.push(`    新しく出た: ${added.join('、')}`)
    }
    if (body.length > 0) lines.push(`■ ${group}`, ...body)
  }
  if (lines.length === 0) lines.push(previous ? '控えから変わっていない' : '問題は見つからなかった')
  return lines
}
