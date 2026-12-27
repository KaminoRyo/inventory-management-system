import type { OrderErrorCode } from './domains/order/errors'
import type { SkuErrorCode } from './domains/sku/errors'
import type { UnitErrorCode } from './domains/unit/errors'
import type { WishErrorCode } from './domains/wish/errors'

export type DomainErrorCode = SkuErrorCode | OrderErrorCode | UnitErrorCode | WishErrorCode

export default {
  domains: {
    sku: [],
    order: [],
    unit: ['sku', 'order'],
    wish: ['sku'],
  },
  tables: {
    sku: ['sku', 'category'],
    order: ['order', 'orderItem', 'shipping', 'dealMethod'],
    unit: ['unit'],
    wish: ['wish'],
  },
  errors: {
    SKU_NOT_FOUND: 404,
    SKU_CATEGORY_NOT_FOUND: 422,
    SKU_CATEGORY_DUPLICATED: 409,
    ORDER_NOT_FOUND: 404,
    ORDER_DEAL_METHOD_NOT_FOUND: 422,
    ORDER_DEAL_METHOD_DUPLICATED: 409,
    ORDER_SHIPPING_NOT_SHARABLE: 422,
    UNIT_NOT_FOUND: 404,
    UNIT_NOT_HELD: 409,
    UNIT_SOLD_BEFORE_PURCHASE: 422,
    UNIT_RATIO_EXCEEDS_REMAINDER: 422,
    UNIT_ORDER_NOT_PURCHASE: 422,
    WISH_NOT_FOUND: 404,
    WISH_URL_DUPLICATED: 409,
  } satisfies Record<DomainErrorCode, number>,
}
