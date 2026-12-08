-- CreateTable
CREATE TABLE "MaterialAlias" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "materialId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaterialAlias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MaterialAlias_key_key" ON "MaterialAlias"("key");

-- AddForeignKey
ALTER TABLE "MaterialAlias" ADD CONSTRAINT "MaterialAlias_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;
