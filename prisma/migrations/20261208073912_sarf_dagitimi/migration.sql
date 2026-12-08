-- CreateTable
CREATE TABLE "ProductionOrderAllocation" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "recipeId" INTEGER NOT NULL DEFAULT 0,
    "plannedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "allocatedQty" DECIMAL(14,4),

    CONSTRAINT "ProductionOrderAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductionOrderAllocation_orderId_materialId_productId_reci_key" ON "ProductionOrderAllocation"("orderId", "materialId", "productId", "recipeId");

-- AddForeignKey
ALTER TABLE "ProductionOrderAllocation" ADD CONSTRAINT "ProductionOrderAllocation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ProductionOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrderAllocation" ADD CONSTRAINT "ProductionOrderAllocation_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrderAllocation" ADD CONSTRAINT "ProductionOrderAllocation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
