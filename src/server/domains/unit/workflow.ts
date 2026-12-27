import { withTransaction } from '../../fw/prisma'
import type { Principal } from '../../fw/principal'
import { err, ok, type Result } from '../../fw/result'
import type { OrderErrorCode } from '../order/errors'
import { linkOrderUnits, loadOrders, registerOrder } from '../order/workflow'
import type { SkuErrorCode } from '../sku/errors'
import { findSkusByIds, listCategories, listSkus } from '../sku/store'
import type { UnitErrorCode } from './errors'
import {
  type UnitDetail,
  type UnitLedger,
  type UnitListItem,
  type UnitSale,
  unitBuildDetail,
  unitBuildLedger,
  unitBuildSales,
  unitCanBeSold,
  unitCanBeSplit,
  unitIsSoldBeforePurchase,
  unitTakeFromRemainder,
} from './logic'
import type { NewUnitInput, RegisterPurchaseInput, RegisterSaleInput, UpdateUnitInput } from './parse'
import { createUnits, getUnitWriteLock, listUnits, updateUnit } from './store'

type WriteErrorCode = UnitErrorCode | OrderErrorCode | SkuErrorCode

const loadLedger = async (ownerId: number): Promise<UnitLedger> => {
  const [units, { orders }, skus, categories] = await Promise.all([
    listUnits(ownerId),
    loadOrders(ownerId),
    listSkus(ownerId),
    listCategories(ownerId),
  ])
  return unitBuildLedger({ units, orders, skus, categories })
}

export const listUnitsWorkflow = async ({
  ownerId,
}: Principal): Promise<Result<{ units: UnitListItem[] }, never>> =>
  ok({ units: [...(await loadLedger(ownerId)).items.values()] })

export const listSalesWorkflow = async ({ ownerId }: Principal): Promise<Result<{ sales: UnitSale[] }, never>> =>
  ok({ sales: unitBuildSales(await loadLedger(ownerId)) })

const loadDetail = async (ownerId: number, id: number): Promise<Result<UnitDetail, UnitErrorCode>> => {
  const detail = unitBuildDetail(await loadLedger(ownerId), id)
  return detail ? ok(detail) : err('UNIT_NOT_FOUND')
}

export const getUnitWorkflow = ({ ownerId }: Principal, id: number): Promise<Result<UnitDetail, UnitErrorCode>> =>
  loadDetail(ownerId, id)

const checkSkus = async (
  ownerId: number,
  units: { skuId?: number | null | undefined }[],
): Promise<Result<null, SkuErrorCode>> => {
  const ids = [...new Set(units.flatMap((u) => u.skuId ?? []))]
  const found = await findSkusByIds(ownerId, ids)
  return found.size === ids.length ? ok(null) : err('SKU_NOT_FOUND')
}

export const updateUnitWorkflow = (
  { ownerId }: Principal,
  id: number,
  input: UpdateUnitInput,
): Promise<Result<UnitDetail, WriteErrorCode>> =>
  withTransaction(async () => {
    const before = await loadDetail(ownerId, id)
    if (!before.ok) return before
    const skus = await checkSkus(ownerId, [input])
    if (!skus.ok) return skus
    await updateUnit(ownerId, id, input)
    return loadDetail(ownerId, id)
  })

export const splitUnitWorkflow = (
  { ownerId }: Principal,
  id: number,
  children: NewUnitInput[],
): Promise<Result<UnitDetail, WriteErrorCode>> =>
  withTransaction(async () => {
    await getUnitWriteLock(ownerId)
    const parent = await loadDetail(ownerId, id)
    if (!parent.ok) return parent
    if (!unitCanBeSplit(parent.value.unit)) return err('UNIT_NOT_HELD')
    const skus = await checkSkus(ownerId, children)
    if (!skus.ok) return skus
    await createUnits(ownerId, id, children)
    return loadDetail(ownerId, id)
  })

export const registerPurchaseWorkflow = (
  { ownerId }: Principal,
  input: RegisterPurchaseInput,
): Promise<Result<{ orderId: number; unitIds: number[] }, WriteErrorCode>> =>
  withTransaction(async () => {
    const { units, ...order } = input
    const skus = await checkSkus(ownerId, units)
    if (!skus.ok) return skus
    // 購入には手数料が無い
    const created = await registerOrder(ownerId, { ...order, isPurchase: true, fee: 0 })
    if (!created.ok) return created
    const unitIds = await createUnits(ownerId, null, units)
    await linkOrderUnits(ownerId, created.value.id, unitIds)
    return ok({ orderId: created.value.id, unitIds })
  })

/** 後から見つかった物を、既にある購入の取引に足す。未検品の残りがあれば、その比率から引く */
export const addUnitsToPurchaseWorkflow = (
  { ownerId }: Principal,
  orderId: number,
  units: NewUnitInput[],
): Promise<Result<{ orderId: number; unitIds: number[] }, WriteErrorCode>> =>
  withTransaction(async () => {
    await getUnitWriteLock(ownerId)
    const ledger = await loadLedger(ownerId)
    const order = ledger.orders.get(orderId)
    if (!order) return err('ORDER_NOT_FOUND')
    if (!order.isPurchase) return err('UNIT_ORDER_NOT_PURCHASE')
    const skus = await checkSkus(ownerId, units)
    if (!skus.ok) return skus
    const remainder = order.unitIds
      .map((id) => ledger.items.get(id))
      .find((u) => u?.kind === 'uninspected' && u.purchaseCostDistributionRatio !== null)
    if (remainder) {
      const rest = unitTakeFromRemainder(
        remainder.purchaseCostDistributionRatio ?? 0,
        units.map((u) => u.purchaseCostDistributionRatio),
      )
      if (rest === null) return err('UNIT_RATIO_EXCEEDS_REMAINDER')
      await updateUnit(ownerId, remainder.id, { purchaseCostDistributionRatio: rest })
    }
    const unitIds = await createUnits(ownerId, null, units)
    await linkOrderUnits(ownerId, orderId, unitIds)
    return ok({ orderId, unitIds })
  })

export const registerSaleWorkflow = (
  { ownerId }: Principal,
  input: RegisterSaleInput,
): Promise<Result<{ orderId: number; unitIds: number[] }, WriteErrorCode>> =>
  withTransaction(async () => {
    await getUnitWriteLock(ownerId)
    const { unitIds, ...order } = input
    const { items } = await loadLedger(ownerId)
    for (const id of unitIds) {
      const unit = items.get(id)
      if (!unit) return err('UNIT_NOT_FOUND')
      if (!unitCanBeSold(unit)) return err('UNIT_NOT_HELD')
      if (unitIsSoldBeforePurchase(unit, input.createdAt)) return err('UNIT_SOLD_BEFORE_PURCHASE')
    }
    const created = await registerOrder(ownerId, { ...order, isPurchase: false })
    if (!created.ok) return created
    await linkOrderUnits(ownerId, created.value.id, unitIds)
    return ok({ orderId: created.value.id, unitIds })
  })
