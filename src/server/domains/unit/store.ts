import { omitUndefined } from '../../fw/omit-undefined'
import { db } from '../../fw/prisma'
import type { Unit } from './logic'
import type { NewUnitInput, UpdateUnitInput } from './parse'

const select = {
  id: true,
  skuId: true,
  parentUnitId: true,
  kind: true,
  statusRank: true,
  statusComment: true,
  canSell: true,
  isLabeled: true,
  purchaseCostDistributionRatio: true,
  memo: true,
} as const

type Row = Omit<Unit, 'purchaseCostDistributionRatio'> & {
  purchaseCostDistributionRatio: { toNumber(): number } | null
}

const toUnit = (r: Row): Unit => ({
  ...r,
  purchaseCostDistributionRatio: r.purchaseCostDistributionRatio?.toNumber() ?? null,
})

export const listUnits = async (ownerId: number): Promise<Unit[]> =>
  (await db().unit.findMany({ where: { ownerId }, select, orderBy: { id: 'desc' } })).map(toUnit)

/**
 * 持ち主の行をロックする。販売・ばらす処理を1つずつ順に進め、
 * 同時に2回押されても同じ個体が2度売れないようにする。withTransaction() の中で使う
 */
export const getUnitWriteLock = async (ownerId: number): Promise<void> => {
  await db().$queryRaw`select id from users where id = ${ownerId} for update`
}

export const createUnits = async (
  ownerId: number,
  parentUnitId: number | null,
  units: NewUnitInput[],
): Promise<number[]> =>
  (
    await db().unit.createManyAndReturn({
      data: units.map((u) => ({
        ...omitUndefined(u),
        purchaseCostDistributionRatio: u.purchaseCostDistributionRatio,
        ownerId,
        parentUnitId,
      })),
      select: { id: true },
    })
  ).map((u) => u.id)

export const deleteUnits = async (ownerId: number, ids: number[]): Promise<void> => {
  await db().unit.deleteMany({ where: { ownerId, id: { in: ids } } })
}

export const updateUnit = async (ownerId: number, id: number, input: UpdateUnitInput): Promise<void> => {
  await db().unit.update({ where: { ownerId_id: { ownerId, id } }, data: omitUndefined(input) })
}
