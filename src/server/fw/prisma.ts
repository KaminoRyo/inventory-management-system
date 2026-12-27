import { AsyncLocalStorage } from 'node:async_hooks'
import { PrismaPg } from '@prisma/adapter-pg'
import { type Prisma, PrismaClient } from '../../../generated/prisma/client'
import type { Result } from './result'

let client: PrismaClient | undefined

// 接続文字列が無くても import できるよう、最初に使うときに作る
const connect = () => {
  if (client) return client
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL が設定されていない')
  client = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  return client
}

const current = new AsyncLocalStorage<Prisma.TransactionClient>()

/** withTransaction() の中ではそのトランザクション、外では通常の接続を返す */
export const db = (): Prisma.TransactionClient => current.getStore() ?? connect()

class Rollback extends Error {
  constructor(readonly result: Result<unknown, string>) {
    super('rollback')
  }
}

/** コールバックが err を返すか例外を投げると取り消し、ok なら確定する */
export const withTransaction = async <R extends Result<unknown, string>>(run: () => Promise<R>): Promise<R> => {
  if (current.getStore()) return run()
  try {
    return await connect().$transaction(
      (tx) =>
        current.run(tx, async () => {
          const result = await run()
          if (!result.ok) throw new Rollback(result)
          return result
        }),
      // Neon は使わないと止まり、次の接続で起動を待つ
      { maxWait: 15_000, timeout: 30_000 },
    )
  } catch (e) {
    if (e instanceof Rollback) return e.result as R
    throw e
  }
}

export const disconnect = async () => {
  await client?.$disconnect()
  client = undefined
}
