import { useEffect, useSyncExternalStore } from 'react'
import type { OrderErrorCode } from '../../server/domains/order/errors'
import type { SkuErrorCode } from '../../server/domains/sku/errors'
import type { UnitErrorCode } from '../../server/domains/unit/errors'

type ErrorCode = SkuErrorCode | OrderErrorCode | UnitErrorCode

const MESSAGES: Record<ErrorCode, string> = {
  SKU_NOT_FOUND: '品目が見つかりません',
  SKU_CATEGORY_NOT_FOUND: '分類が見つかりません',
  SKU_CATEGORY_DUPLICATED: '同じ名前の分類があります',
  SKU_SITE_NOT_FOUND: 'サイトが見つかりません',
  SKU_PAGE_NOT_FOUND: 'ページが見つかりません',
  SKU_PAGE_DUPLICATED: 'この品目に、同じページがもうあります',
  ORDER_NOT_FOUND: '取引が見つかりません',
  ORDER_DEAL_METHOD_NOT_FOUND: '取引方法が見つかりません',
  ORDER_DEAL_METHOD_DUPLICATED: '同じ名前の取引方法があります',
  ORDER_SHIPPING_NOT_SHARABLE: '指定した取引とは、同じ配送にできません（購入どうし・販売どうしだけです）',
  UNIT_NOT_FOUND: '個体が見つかりません',
  UNIT_NOT_HELD: '手元に無い個体か、仮の行が含まれています',
  UNIT_SOLD_BEFORE_PURCHASE: '販売の日時が、購入の日時より前です',
  UNIT_RATIO_EXCEEDS_REMAINDER: '比率の合計が、未検品の残りの比率を超えています',
  UNIT_ORDER_NOT_PURCHASE: '購入の取引ではありません',
  UNIT_ORDER_NOT_SALE: '販売の取引ではありません',
  UNIT_IN_USE: '売った個体か、ばらした個体が含まれています。先に、その販売かばらしを取り消してください',
  UNIT_NOT_SPLIT: 'この個体は、ばらされていません',
  UNIT_NOT_IN_PURCHASE: '購入の取引に付いていない個体は、消せません',
  UNIT_LAST_IN_PURCHASE: '購入に残る個体がこれだけなので、購入の方を取り消してください',
}

type Problem = { status?: number; code?: string; errors?: { path: string; message: string }[] }

const messageOf = (status: number, p: Problem) => {
  if (p.code === 'INVALID_INPUT') {
    return `入力に誤りがあります: ${(p.errors ?? []).map((e) => `${e.path} ${e.message}`).join(' / ')}`
  }
  return MESSAGES[p.code as ErrorCode] ?? `サーバーでエラーが起きました（${status}）`
}

/** 数字として読めない値は、空（null）として保存されてしまわないよう、送る前に止める */
const encode = (body: unknown) =>
  JSON.stringify(body, (_, v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('数字の欄に、数字として読めない値があります')
    return v
  })

/** 変わった項目だけを取り出す。触っていない項目を、画面の表示に合わせて丸めた値で上書きしないため */
export const changedOnly = <T extends object>(before: T, after: T): Partial<T> =>
  Object.fromEntries(Object.entries(after).filter(([k, v]) => !Object.is(v, before[k as keyof T]))) as Partial<T>

const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const encoded = body === undefined ? undefined : encode(body)
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      ...(encoded === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: encoded }),
    })
  } catch {
    throw new Error('サーバーにつながりません。npm run dev:server が動いているか確かめてください')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(messageOf(res.status, data))
  return data as T
}

type Entry = { data?: unknown; error?: string; loading: boolean; run: number }

const cache = new Map<string, Entry>()
const listeners = new Set<() => void>()
const put = (path: string, entry: Entry) => {
  cache.set(path, entry)
  for (const l of listeners) l()
}

const load = async (path: string) => {
  const before = cache.get(path)
  const run = (before?.run ?? 0) + 1
  put(path, { ...before, loading: true, run })
  // 後から始めた読み込みがあれば、古い応答は捨てる
  const settle = (entry: Omit<Entry, 'loading' | 'run'>) => {
    if (cache.get(path)?.run === run) put(path, { ...entry, loading: false, run })
  }
  try {
    settle({ data: await request('GET', path) })
  } catch (e) {
    settle({ ...(before?.data === undefined ? {} : { data: before.data }), error: (e as Error).message })
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** 一度読んだ結果は覚えておき、書き込みのたびに読み直す */
export const useApi = <T>(path: string): { data?: T; error?: string } => {
  const entry = useSyncExternalStore(subscribe, () => cache.get(path))
  useEffect(() => {
    if (!cache.has(path)) void load(path)
  }, [path])
  return (entry ?? {}) as { data?: T; error?: string }
}

/** next: 書き込みの後に開く画面。消した物の画面を読み直さないよう、読み直しの前に移る */
export const send = async <T>(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body: unknown,
  next?: string,
): Promise<T> => {
  const result = await request<T>(method, path, body)
  if (next !== undefined) window.location.hash = next
  // 開いている画面の分だけ読み直し、残りは次に開いたときに読む
  const open = window.location.hash
  for (const key of [...cache.keys()]) if (key.startsWith('/units/') && !open.includes(key)) cache.delete(key)
  await Promise.all([...cache.keys()].map(load))
  return result
}
