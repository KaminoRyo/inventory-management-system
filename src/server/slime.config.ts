import type { OrderErrorCode } from './domains/order/errors'
import type { SkuErrorCode } from './domains/sku/errors'
import type { UnitErrorCode } from './domains/unit/errors'

export type DomainErrorCode = SkuErrorCode | OrderErrorCode | UnitErrorCode

export default {
  domains: {
    sku: [],
    order: [],
    unit: ['sku', 'order'],
  },
  tables: {
    sku: ['sku', 'category', 'site', 'productPage'],
    order: ['order', 'orderItem', 'shipping', 'dealMethod'],
    unit: ['unit'],
  },
  errors: {
    SKU_NOT_FOUND: 404,
    SKU_CATEGORY_NOT_FOUND: 422,
    SKU_CATEGORY_DUPLICATED: 409,
    SKU_SITE_NOT_FOUND: 404,
    SKU_PAGE_NOT_FOUND: 404,
    SKU_PAGE_DUPLICATED: 409,
    ORDER_NOT_FOUND: 404,
    ORDER_DEAL_METHOD_NOT_FOUND: 422,
    ORDER_DEAL_METHOD_DUPLICATED: 409,
    ORDER_SHIPPING_NOT_SHARABLE: 422,
    UNIT_NOT_FOUND: 404,
    UNIT_NOT_HELD: 409,
    UNIT_SOLD_BEFORE_PURCHASE: 422,
    UNIT_RATIO_EXCEEDS_REMAINDER: 422,
    UNIT_ORDER_NOT_PURCHASE: 422,
    UNIT_ORDER_NOT_SALE: 422,
    UNIT_IN_USE: 409,
    UNIT_NOT_SPLIT: 409,
    UNIT_NOT_IN_PURCHASE: 422,
    UNIT_LAST_IN_PURCHASE: 422,
  } satisfies Record<DomainErrorCode, number>,
}
