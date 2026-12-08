"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { rememberAlias } from "@/lib/material-match";
import { parseReceiptFile, type ReceiptPreviewRow } from "@/lib/receipt-import";
import { cleanName, parseDate } from "@/lib/text";

export type PreviewState = { error?: string; rows?: ReceiptPreviewRow[]; errors?: string[]; fileName?: string } | undefined;

export async function previewReceipt(_: PreviewState, fd: FormData): Promise<PreviewState> {
  const file = fd.get("file");
  const date = parseDate(String(fd.get("date") ?? "")) ?? parseDate(new Date())!;
  if (!(file instanceof File) || file.size === 0) return { error: "Lütfen bir dosya seçin." };
  if (!/\.(xlsx|xlsm|csv|txt)$/i.test(file.name)) return { error: "Yalnızca .xlsx veya .csv dosyası yüklenebilir." };
  try {
    const { rows, errors } = await parseReceiptFile(Buffer.from(await file.arrayBuffer()), file.name, date);
    if (rows.length === 0 && errors.length) return { error: errors[0] };
    return { rows, errors, fileName: file.name };
  } catch (e) {
    return { error: `Dosya okunamadı: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export type ReceiptLineInput = {
  materialId: number;
  date: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  rawQty?: number | null;
  rawUnit?: string | null;
  rawPrice?: number | null;
  /** Dosyada eşleşmeyip elle seçilen satırın kodu/adı: karta bağlanıp hatırlanır */
  remember?: { code: string | null; name: string | null } | null;
};

/** Giriş fişini kaydeder; istenirse birim fiyatları son alış fiyatı olarak fiyat listesine de işler. */
export async function saveReceipt(input: {
  warehouseId: number;
  fileName?: string | null;
  note?: string;
  updatePrices: boolean;
  lines: ReceiptLineInput[];
}): Promise<{ error?: string }> {
  if (!input.warehouseId) return { error: "Depo seçin." };
  const lines = input.lines.filter((l) => l.materialId && l.quantity);
  if (lines.length === 0) return { error: "Kaydedilecek eşleşmiş satır yok." };
  for (const l of lines) {
    if (!parseDate(l.date)) return { error: "Geçersiz tarih." };
    if (!(l.unitPrice >= 0)) return { error: "Birim fiyatlar negatif olamaz." };
  }
  const receipt = await db.stockReceipt.create({
    data: {
      warehouseId: input.warehouseId,
      fileName: input.fileName ?? null,
      note: cleanName(input.note) || null,
      updatePrices: input.updatePrices,
      lines: {
        create: lines.map((l) => ({
          materialId: l.materialId,
          date: parseDate(l.date)!,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          amount: l.amount,
          rawQty: l.rawQty ?? null,
          rawUnit: l.rawUnit ?? null,
          rawPrice: l.rawPrice ?? null,
        })),
      },
    },
  });
  for (const l of lines) if (l.remember) await rememberAlias(l.remember.code, l.remember.name, l.materialId);
  if (input.updatePrices) await applyReceiptPrices(receipt.id);
  revalidatePath("/", "layout");
  redirect(`/girisler/${receipt.id}`);
}

/**
 * Fişteki her malzeme ve gün için son alış fiyatını fiyat listesine yazar.
 * Aynı gün birden fazla alış varsa ağırlıklı ortalama (toplam tutar ÷ toplam miktar) kullanılır.
 */
async function applyReceiptPrices(receiptId: number) {
  const lines = await db.stockReceiptLine.findMany({ where: { receiptId } });
  const agg = new Map<string, { materialId: number; date: Date; qty: number; amount: number }>();
  for (const l of lines) {
    const k = `${l.materialId}|${l.date.toISOString()}`;
    const a = agg.get(k) ?? { materialId: l.materialId, date: l.date, qty: 0, amount: 0 };
    a.qty += Number(l.quantity);
    a.amount += Number(l.amount);
    agg.set(k, a);
  }
  for (const a of agg.values()) {
    if (a.qty <= 0) continue;
    const price = a.amount / a.qty;
    await db.materialPrice.upsert({
      where: { materialId_date: { materialId: a.materialId, date: a.date } },
      update: { unitPrice: price, rawPrice: price, source: "GİRİŞ" },
      create: { materialId: a.materialId, date: a.date, unitPrice: price, rawPrice: price, source: "GİRİŞ" },
    });
  }
}

export async function deleteReceipt(fd: FormData) {
  const id = Number(fd.get("id"));
  await db.stockReceipt.delete({ where: { id } });
  revalidatePath("/", "layout");
  redirect("/girisler");
}
