"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { computeStock } from "@/lib/stock";
import { loadPriceBook, priceAt } from "@/lib/cost";
import { findCol, readTable } from "@/lib/price-import";
import { cleanName, nameKey, parseDate, parseNumber } from "@/lib/text";

export type AdjustmentPayload = {
  warehouseId: number;
  date: string;
  note: string;
  lines: { materialId: number; increase: string; decrease: string }[];
};

/** Sayım farkı fişini kaydeder: artacak miktarlar stoğa eklenir, azalacak miktarlar düşülür. */
export async function saveAdjustment(p: AdjustmentPayload): Promise<{ error?: string; id?: number }> {
  const date = parseDate(p.date);
  if (!date) return { error: "Tarih seçin." };
  const lines: { materialId: number; increase: number; decrease: number }[] = [];
  for (const l of p.lines) {
    const inc = l.increase.trim() ? parseNumber(l.increase) : 0;
    const dec = l.decrease.trim() ? parseNumber(l.decrease) : 0;
    if (inc === null || dec === null || inc < 0 || dec < 0) return { error: "Artacak / azalacak miktarlar sıfır veya pozitif sayı olmalı." };
    if (inc === 0 && dec === 0) continue;
    lines.push({ materialId: l.materialId, increase: inc, decrease: dec });
  }
  if (lines.length === 0) return { error: "En az bir malzemeye artacak veya azalacak miktar girin." };
  const ids = lines.map((l) => l.materialId);
  const [stock, book] = await Promise.all([computeStock(p.warehouseId, date), loadPriceBook(ids, date)]);
  const sys = new Map(stock.map((s) => [s.materialId, s.current]));
  const adj = await db.stockAdjustment.create({
    data: {
      warehouseId: p.warehouseId,
      date,
      note: cleanName(p.note) || null,
      lines: {
        create: lines.map((l) => ({
          materialId: l.materialId,
          systemQty: sys.get(l.materialId) ?? 0,
          increase: l.increase,
          decrease: l.decrease,
          unitPrice: priceAt(book, l.materialId, date),
        })),
      },
    },
  });
  revalidatePath("/stok", "layout");
  return { id: adj.id };
}

export async function deleteAdjustment(fd: FormData) {
  const id = Number(fd.get("id"));
  await db.stockAdjustment.delete({ where: { id } });
  revalidatePath("/stok", "layout");
  redirect("/stok/fark");
}

export type AdjustmentFileState =
  | { error?: string; values?: Record<number, { increase: number; decrease: number }>; unmatched?: string[]; rowCount?: number; nonce?: number }
  | undefined;

/**
 * Sayım farkı dosyasını okur (kaydetmez): ekrandaki tabloya doldurulur, kullanıcı kontrol edip kaydeder.
 * Sütunlar: "Stok Kodu" veya "Malzeme Adı"; "Artacak" ve "Azalacak" (ya da artı/eksi işaretli tek "Fark" sütunu).
 */
export async function readAdjustmentFile(_: AdjustmentFileState, fd: FormData): Promise<AdjustmentFileState> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Dosya seçin." };
  const table = await readTable(Buffer.from(await file.arrayBuffer()), file.name);
  let cols = { code: -1, name: -1, inc: -1, dec: -1, diff: -1 };
  let headerIdx = -1;
  for (let i = 0; i < Math.min(10, table.length); i++) {
    const h = table[i].map((x) => nameKey(x));
    const code = findCol(h, ["STOK KODU", "MALZEME KODU", "ERP KODU", "KOD"]);
    const name = findCol(h, ["MALZEME ADI", "STOK ADI", "MALZEME"]);
    const inc = findCol(h, ["ARTACAK", "ARTIŞ", "FAZLA"]);
    const dec = findCol(h, ["AZALACAK", "AZALIŞ", "EKSİK"]);
    const diff = findCol(h, ["SAYIM FARKI", "FARK"]);
    if ((code >= 0 || name >= 0) && (inc >= 0 || dec >= 0 || diff >= 0)) {
      headerIdx = i;
      cols = { code, name: name === code ? -1 : name, inc, dec, diff };
      break;
    }
  }
  if (headerIdx < 0) return { error: "Dosyada 'Malzeme Adı' (veya 'Stok Kodu') ile 'Artacak' / 'Azalacak' (ya da 'Fark') sütunları bulunamadı." };
  const materials = await db.material.findMany({ select: { id: true, name: true, erpCode: true } });
  const byCode = new Map(materials.filter((m) => m.erpCode).map((m) => [nameKey(m.erpCode), m]));
  const byName = new Map(materials.map((m) => [nameKey(m.name), m]));
  const values: Record<number, { increase: number; decrease: number }> = {};
  const unmatched: string[] = [];
  let rowCount = 0;
  for (let i = headerIdx + 1; i < table.length; i++) {
    const r = table[i];
    const code = cols.code >= 0 ? cleanName(r[cols.code]) : "";
    const name = cols.name >= 0 ? cleanName(r[cols.name]) : "";
    if (!code && !name) continue;
    let inc = cols.inc >= 0 ? (parseNumber(r[cols.inc]) ?? 0) : 0;
    let dec = cols.dec >= 0 ? (parseNumber(r[cols.dec]) ?? 0) : 0;
    if (cols.diff >= 0 && cols.inc < 0 && cols.dec < 0) {
      const d = parseNumber(r[cols.diff]) ?? 0;
      inc = d > 0 ? d : 0;
      dec = d < 0 ? -d : 0;
    }
    if (!inc && !dec) continue;
    rowCount++;
    const m = (code && byCode.get(nameKey(code))) || (name && byName.get(nameKey(name))) || null;
    if (!m) {
      unmatched.push(code ? `${code}${name ? ` – ${name}` : ""}` : name);
      continue;
    }
    const v = (values[m.id] ??= { increase: 0, decrease: 0 });
    v.increase += Math.abs(inc);
    v.decrease += Math.abs(dec);
  }
  return { values, unmatched, rowCount, nonce: Date.now() };
}
