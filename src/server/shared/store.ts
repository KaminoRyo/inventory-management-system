import { db } from '../fw/prisma'

/** どのドメインにも属さない表（users）の読み取り */
export const listUserIds = async (): Promise<number[]> =>
  (await db().user.findMany({ select: { id: true }, orderBy: { id: 'asc' }, take: 2 })).map((u) => u.id)
