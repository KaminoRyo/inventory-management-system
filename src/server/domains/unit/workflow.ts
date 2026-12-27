import { withTransaction } from '../../fw/prisma'
import type { Principal } from '../../fw/principal'
import { err, ok, type Result } from '../../fw/result'
import type { OrderErrorCode } from '../order/errors'
import { linkOrderUnits, loadOrders, registerOrder, removeOrder, unlinkOrderUnits } from '../order/workflow'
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
  unitCanBeRemoved,
  unitCanBeSold,
  unitCanBeSplit,
  unitFindRemainder,
  unitIsSoldBeforePurchase,
  unitReturnToRemainder,
  unitTakeFromRemainder,
} from './logic'
import type { NewUnitInput, RegisterPurchaseInput, RegisterSaleInput, UpdateUnitInput } from './parse'
import { createUnits, deleteUnits, getUnitWriteLock, listUnits, updateUnit } from './store'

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

const pickUnits = (ledger: UnitLedger, ids: number[]): UnitListItem[] =>
  ids.flatMap((id) => ledger.items.get(id) ?? [])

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
    const created = await registerOrder(ownerId, {
      ...order,
      isPurchase: true,
      fee: 0,
      buyerPaysShipping: null,
    })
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
    const remainder = unitFindRemainder(pickUnits(ledger, order.unitIds))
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

/** 販売を取り消す。個体は手元に戻る */
export const cancelSaleWorkflow = (
  { ownerId }: Principal,
  orderId: number,
): Promise<Result<null, WriteErrorCode>> =>
  withTransaction(async () => {
    await getUnitWriteLock(ownerId)
    const order = (await loadLedger(ownerId)).orders.get(orderId)
    if (!order) return err('ORDER_NOT_FOUND')
    if (order.isPurchase) return err('UNIT_ORDER_NOT_SALE')
    return removeOrder(ownerId, orderId)
  })

/** 購入を、個体ごと取り消す。1つでも売ったか、ばらした個体があれば拒む */
export const cancelPurchaseWorkflow = (
  { ownerId }: Principal,
  orderId: number,
): Promise<Result<null, WriteErrorCode>> =>
  withTransaction(async () => {
    await getUnitWriteLock(ownerId)
    const ledger = await loadLedger(ownerId)
    const order = ledger.orders.get(orderId)
    if (!order) return err('ORDER_NOT_FOUND')
    if (!order.isPurchase) return err('UNIT_ORDER_NOT_PURCHASE')
    if (!pickUnits(ledger, order.unitIds).every(unitCanBeRemoved)) return err('UNIT_IN_USE')
    const removed = await removeOrder(ownerId, orderId)
    if (!removed.ok) return removed
    await deleteUnits(ownerId, order.unitIds)
    return ok(null)
  })

/** ばらしを取り消し、子を消して親を手元に戻す */
export const cancelSplitWorkflow = (
  { ownerId }: Principal,
  id: number,
): Promise<Result<UnitDetail, WriteErrorCode>> =>
  withTransaction(async () => {
    await getUnitWriteLock(ownerId)
    const parent = await loadDetail(ownerId, id)
    if (!parent.ok) return parent
    const { children } = parent.value
    if (children.length === 0) return err('UNIT_NOT_SPLIT')
    if (!children.every(unitCanBeRemoved)) return err('UNIT_IN_USE')
    await deleteUnits(ownerId, children.map((u) => u.id))
    return loadDetail(ownerId, id)
  })

/** 購入から個体を1つ消す。未検品の残りがあれば、その比率に戻す */
export const removeUnitWorkflow = (
  { ownerId }: Principal,
  id: number,
): Promise<Result<null, WriteErrorCode>> =>
  withTransaction(async () => {
    await getUnitWriteLock(ownerId)
    const detail = await loadDetail(ownerId, id)
    if (!detail.ok) return detail
    const { unit, purchase, siblings } = detail.value
    if (!purchase || unit.parentUnitId !== null) return err('UNIT_NOT_IN_PURCHASE')
    if (!unitCanBeRemoved(unit)) return err('UNIT_IN_USE')
    if (siblings.length === 0) return err('UNIT_LAST_IN_PURCHASE')
    const remainder = unitFindRemainder(siblings)
    if (remainder) {
      await updateUnit(ownerId, remainder.id, {
        purchaseCostDistributionRatio: unitReturnToRemainder(
          remainder.purchaseCostDistributionRatio ?? 0,
          unit.purchaseCostDistributionRatio,
        ),
      })
    }
    await unlinkOrderUnits(ownerId, [id])
    await deleteUnits(ownerId, [id])
    return ok(null)
  })
