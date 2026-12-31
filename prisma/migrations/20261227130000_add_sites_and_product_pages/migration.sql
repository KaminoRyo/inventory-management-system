-- CreateTable
CREATE TABLE "sites" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "is_shop" BOOLEAN,

    CONSTRAINT "sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_pages" (
    "id" SERIAL NOT NULL,
    "owner_id" INTEGER NOT NULL,
    "sku_id" INTEGER NOT NULL,
    "site_id" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "is_official" BOOLEAN,
    "memo" TEXT,

    CONSTRAINT "product_pages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sites_owner_id_id_key" ON "sites"("owner_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sites_owner_id_host_key" ON "sites"("owner_id", "host");

-- CreateIndex
CREATE INDEX "product_pages_owner_id_site_id_idx" ON "product_pages"("owner_id", "site_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_pages_owner_id_sku_id_url_key" ON "product_pages"("owner_id", "sku_id", "url");

-- AddForeignKey
ALTER TABLE "sites" ADD CONSTRAINT "sites_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_pages" ADD CONSTRAINT "product_pages_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_pages" ADD CONSTRAINT "product_pages_owner_id_sku_id_fkey" FOREIGN KEY ("owner_id", "sku_id") REFERENCES "skus"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_pages" ADD CONSTRAINT "product_pages_owner_id_site_id_fkey" FOREIGN KEY ("owner_id", "site_id") REFERENCES "sites"("owner_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

