-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "unit_kind" AS ENUM ('normal', 'uninspected', 'unmanaged');

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skus" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "category_id" INTEGER,
    "name" TEXT NOT NULL,
    "maker" TEXT,
    "jan" TEXT,
    "width" DECIMAL,
    "depth" DECIMAL,
    "height" DECIMAL,
    "weight" DECIMAL,

    CONSTRAINT "skus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "units" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "sku_id" INTEGER,
    "parent_unit_id" INTEGER,
    "kind" "unit_kind" NOT NULL DEFAULT 'normal',
    "status_rank" INTEGER,
    "status_comment" TEXT,
    "can_sell" BOOLEAN,
    "is_labeled" BOOLEAN,
    "purchase_cost_distribution_ratio" DECIMAL,
    "memo" TEXT,

    CONSTRAINT "units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_methods" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "deal_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shippings" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "price" INTEGER,
    "memo" TEXT,

    CONSTRAINT "shippings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "is_purchase" BOOLEAN NOT NULL,
    "shipping_id" INTEGER,
    "deal_method_id" INTEGER,
    "title" TEXT,
    "price" DECIMAL,
    "fee" INTEGER,
    "shipping_fee_distribution_ratio" DECIMAL,
    "external_order_number" TEXT,
    "memo" TEXT,
    "created_at" TIMESTAMPTZ(3),

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "order_id" INTEGER NOT NULL,
    "unit_id" INTEGER NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "categories_owner_id_id_key" ON "categories"("owner_id", "id");

-- CreateIndex
CREATE INDEX "skus_owner_id_category_id_idx" ON "skus"("owner_id", "category_id");

-- CreateIndex
CREATE INDEX "skus_owner_id_jan_idx" ON "skus"("owner_id", "jan");

-- CreateIndex
CREATE UNIQUE INDEX "skus_owner_id_id_key" ON "skus"("owner_id", "id");

-- CreateIndex
CREATE INDEX "units_owner_id_sku_id_idx" ON "units"("owner_id", "sku_id");

-- CreateIndex
CREATE INDEX "units_owner_id_parent_unit_id_idx" ON "units"("owner_id", "parent_unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "units_owner_id_id_key" ON "units"("owner_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "deal_methods_owner_id_id_key" ON "deal_methods"("owner_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "shippings_owner_id_id_key" ON "shippings"("owner_id", "id");

-- CreateIndex
CREATE INDEX "orders_owner_id_shipping_id_idx" ON "orders"("owner_id", "shipping_id");

-- CreateIndex
CREATE INDEX "orders_owner_id_deal_method_id_idx" ON "orders"("owner_id", "deal_method_id");

-- CreateIndex
CREATE INDEX "orders_owner_id_created_at_idx" ON "orders"("owner_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_owner_id_id_key" ON "orders"("owner_id", "id");

-- CreateIndex
CREATE INDEX "order_items_owner_id_order_id_idx" ON "order_items"("owner_id", "order_id");

-- CreateIndex
CREATE INDEX "order_items_owner_id_unit_id_idx" ON "order_items"("owner_id", "unit_id");

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skus" ADD CONSTRAINT "skus_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skus" ADD CONSTRAINT "skus_owner_id_category_id_fkey" FOREIGN KEY ("owner_id", "category_id") REFERENCES "categories"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "units" ADD CONSTRAINT "units_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "units" ADD CONSTRAINT "units_owner_id_sku_id_fkey" FOREIGN KEY ("owner_id", "sku_id") REFERENCES "skus"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "units" ADD CONSTRAINT "units_owner_id_parent_unit_id_fkey" FOREIGN KEY ("owner_id", "parent_unit_id") REFERENCES "units"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "deal_methods" ADD CONSTRAINT "deal_methods_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shippings" ADD CONSTRAINT "shippings_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_owner_id_shipping_id_fkey" FOREIGN KEY ("owner_id", "shipping_id") REFERENCES "shippings"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_owner_id_deal_method_id_fkey" FOREIGN KEY ("owner_id", "deal_method_id") REFERENCES "deal_methods"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_owner_id_order_id_fkey" FOREIGN KEY ("owner_id", "order_id") REFERENCES "orders"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_owner_id_unit_id_fkey" FOREIGN KEY ("owner_id", "unit_id") REFERENCES "units"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

