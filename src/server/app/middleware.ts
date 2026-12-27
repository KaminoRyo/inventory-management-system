import { createMiddleware } from 'hono/factory'
import { type AppEnv, problem } from '../fw/http'
import { listUserIds } from '../shared/store'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

/**
 * ログインができるまでの守り。
 * 他のサイトを開いたブラウザ経由で、手元のサーバーを読み書きされるのを防ぐ
 */
export const localOnly = createMiddleware(async (c, next) => {
  const host = c.req.header('Host') ?? new URL(c.req.url).host
  if (!LOCAL_HOSTS.has(host.replace(/:\d+$/, ''))) return problem(403)
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    // JSON の要求は、許可していない他のサイトからはブラウザが送らない
    if (c.req.header('Content-Type')?.split(';')[0]?.trim() !== 'application/json') return problem(415)
  }
  await next()
})

let ownerId: number | undefined

/** 持ち主を決める。OWNER_ID が無ければ、ユーザーが1人だけのときに限りその人にする */
const resolveOwnerId = async () => {
  if (process.env.OWNER_ID) {
    const id = Number(process.env.OWNER_ID)
    if (!Number.isInteger(id) || id <= 0) throw new Error('OWNER_ID が正の整数でない')
    return id
  }
  const [first, second] = await listUserIds()
  if (first === undefined) throw new Error('ユーザーが1人も登録されていない')
  if (second !== undefined) throw new Error('ユーザーが複数いるので、OWNER_ID で持ち主を指定する')
  return first
}

export const principal = createMiddleware<AppEnv>(async (c, next) => {
  ownerId ??= await resolveOwnerId()
  c.set('principal', { ownerId })
  await next()
})
