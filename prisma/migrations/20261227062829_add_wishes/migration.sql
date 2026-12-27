-- CreateEnum
CREATE TYPE "wish_status" AS ENUM ('buy', 'hold', 'reserved', 'skip');

-- CreateTable
CREATE TABLE "wishes" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "sku_id" INTEGER,
    "status" "wish_status",
    "title" TEXT NOT NULL,
    "maker" TEXT,
    "shop" TEXT,
    "url" TEXT,
    "price" INTEGER,
    "release_month" TEXT,
    "memo" TEXT,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wishes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wishes_owner_id_sku_id_idx" ON "wishes"("owner_id", "sku_id");

-- CreateIndex
CREATE UNIQUE INDEX "wishes_owner_id_id_key" ON "wishes"("owner_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "wishes_owner_id_url_key" ON "wishes"("owner_id", "url");

-- AddForeignKey
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_owner_id_sku_id_fkey" FOREIGN KEY ("owner_id", "sku_id") REFERENCES "skus"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
