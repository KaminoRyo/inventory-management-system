-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "buyer_pays_shipping" BOOLEAN;

-- 既存の販売を取引方法から埋める。ヤフオクは買い手、メルカリとラクマは売り手の負担（本人決定 2026-12-27）
-- それ以外の取引方法は分からないので空のままにする
UPDATE "orders" o
SET "buyer_pays_shipping" = (m."name" ~ 'オークション|ヤフオク')
FROM "deal_methods" m
WHERE m."owner_id" = o."owner_id" AND m."id" = o."deal_method_id"
  AND NOT o."is_purchase"
  AND m."name" ~ 'オークション|ヤフオク|メルカリ|ラクマ';
