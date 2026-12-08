"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { importStock, type StockImportResult } from "@/lib/stock-import";
import { cleanName, parseDate, parseNumber } from "@/lib/text";

export type FormState = { error?: string; ok?: string } | undefined;

export async function createWarehouse(_: FormState, fd: FormData): Promise<FormState> {
  const name = cleanName(fd.get("name"));
  if (!name) return { error: "Depo adı boş olamaz." };
  let id: number;
  try {
    id = (await db.warehouse.create({ data: { name } })).id;
  } catch {
    return { error: "Bu adla bir depo zaten var." };
  }
  revalidatePath("/stok");
  redirect(`/stok?depo=${id}`);
}

/** Tek malzemenin sayım miktarını kaydeder. Boş bırakılırsa kayıt silinir. */
export async function setStockCount(input: { warehouseId: number; materialId: number; date: string; quantity: string }) {
  const date = parseDate(input.date);
  if (!date) throw new Error("Geçersiz tarih");
  const key = { warehouseId_materialId_date: { warehouseId: input.warehouseId, materialId: input.materialId, date } };
  const q = parseNumber(input.quantity);
  if (input.quantity.trim() === "" || q === null) {
    await db.stockCount.deleteMany({ where: { warehouseId: input.warehouseId, materialId: input.materialId, date } });
  } else {
    if (q < 0) throw new Error("Miktar negatif olamaz");
    await db.stockCount.upsert({
      where: key,
      update: { quantity: q },
      create: { warehouseId: input.warehouseId, materialId: input.materialId, date, quantity: q },
    });
  }
  revalidatePath("/stok");
}

export type StockUploadState = { error?: string; result?: StockImportResult } | undefined;

export async function uploadStock(_: StockUploadState, fd: FormData): Promise<StockUploadState> {
  const file = fd.get("file");
  const warehouseId = Number(fd.get("warehouseId"));
  const date = parseDate(String(fd.get("date") ?? ""));
  if (!(file instanceof File) || file.size === 0) return { error: "Lütfen bir dosya seçin." };
  if (!warehouseId || !date) return { error: "Depo ve tarih seçin." };
  if (!/\.(xlsx|xlsm|csv|txt)$/i.test(file.name)) return { error: "Yalnızca .xlsx veya .csv dosyası yüklenebilir." };
  try {
    const result = await importStock(Buffer.from(await file.arrayBuffer()), file.name, warehouseId, date);
    revalidatePath("/stok");
    return { result };
  } catch (e) {
    return { error: `Dosya okunamadı: ${e instanceof Error ? e.message : String(e)}` };
  }
}
