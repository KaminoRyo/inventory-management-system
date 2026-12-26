import ExcelJS from 'exceljs'

/** シートの1行。見出しの列名ごとの値を、型を付けずに文字列で持つ */
export type RawRow = { rowNumber: number; values: Record<string, string | null> }
export type RawSheet = { name: string; columns: string[]; rows: RawRow[] }

export const SHEET_NAMES = [
  'shippings',
  'deal_methods',
  'orders',
  'order_id_other_platform_order_id',
  'order_item',
  'items',
  'item_types',
  'sale',
] as const
export type SheetName = (typeof SHEET_NAMES)[number]

/** Excel のシート名は31文字までなので、書き出すと長い名前が切り詰められる */
const excelName = (name: string) => name.slice(0, 31)

const pad = (n: number) => String(n).padStart(2, '0')

/** Excel の日時はタイムゾーンを持たず、exceljs は UTC として返す。見えているとおりの日時を文字列にする */
const dateToText = (date: Date): string | null => {
  if (Number.isNaN(date.getTime())) return null
  const d = new Date(Math.round(date.getTime() / 1000) * 1000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
}

export const cellToText = (value: ExcelJS.CellValue | undefined): string | null => {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (value instanceof Date) return dateToText(value)
  if ('error' in value) return value.error
  if ('richText' in value) return value.richText.map((t) => t.text).join('')
  if ('formula' in value || 'sharedFormula' in value) return cellToText(value.result)
  if ('hyperlink' in value) return cellToText(value.text as ExcelJS.CellValue)
  throw new Error(`扱えない値: ${JSON.stringify(value)}`)
}

export const readSpreadsheet = async (file: string): Promise<Record<SheetName, RawSheet>> => {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(file)
  const entries = SHEET_NAMES.map((name): [SheetName, RawSheet] => {
    const sheet = workbook.getWorksheet(excelName(name))
    if (!sheet) throw new Error(`シート ${name} が無い`)
    const columns: string[] = []
    for (let c = 1; c <= sheet.columnCount; c++) {
      const header = cellToText(sheet.getCell(1, c).value)
      if (header === null) break
      columns.push(header)
    }
    if (new Set(columns).size !== columns.length) throw new Error(`シート ${name} の見出しが重複している`)
    const rows: RawRow[] = []
    for (let r = 2; r <= sheet.rowCount; r++) {
      const values = Object.fromEntries(columns.map((h, i) => [h, cellToText(sheet.getCell(r, i + 1).value)]))
      if (Object.values(values).some((v) => v !== null)) rows.push({ rowNumber: r, values })
    }
    return [name, { name, columns, rows }]
  })
  return Object.fromEntries(entries) as Record<SheetName, RawSheet>
}
