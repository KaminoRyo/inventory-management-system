import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { z } from 'zod'
import config, { type DomainErrorCode } from '../slime.config'
import type { Principal } from './principal'
import type { Result } from './result'

export type AppEnv = { Variables: { principal: Principal } }

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  500: 'Internal Server Error',
}

/** Problem Details（RFC 9457）の応答 */
export const problem = (status: number, extra: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ title: TITLES[status] ?? 'Error', status, ...extra }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

/** Workflow の結果を応答にする。拒否のコードは slime.config.ts の表で HTTP の状態に直す */
export const json = <T>(c: Context, result: Result<T, DomainErrorCode>, status: 200 | 201 = 200) =>
  result.ok
    ? c.json(result.value as object, status)
    : problem(config.errors[result.code], { code: result.code })

const validate = <S extends z.ZodType>(schema: S, value: unknown): z.output<S> => {
  const parsed = schema.safeParse(value)
  if (parsed.success) return parsed.data
  const errors = parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
  throw new HTTPException(400, { res: problem(400, { code: 'INVALID_INPUT', errors }) })
}

export const readBody = async <S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> => {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    throw new HTTPException(400, { res: problem(400, { code: 'INVALID_INPUT', errors: [] }) })
  }
  return validate(schema, body)
}

export const readId = (c: Context): number => {
  const raw = c.req.param('id') ?? ''
  const id = Number(raw)
  if (!/^[1-9]\d*$/.test(raw) || id > 2_147_483_647) {
    throw new HTTPException(404, { res: problem(404) })
  }
  return id
}
