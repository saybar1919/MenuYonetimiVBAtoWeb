import { db } from "@/lib/db";

/**
 * Depo stok durumu (bir tarih itibarıyla):
 *   mevcut = son sayım / ilk mevcut + o tarihten itibaren girişler − kesinleşmiş sarflar ± sayım farkları
 * Sayım / ilk mevcut, girildiği günün GÜN SONU stoğudur (örn. sistemin açılışından bir önceki günün gün sonu sayımı);
 * yalnız sayım tarihinden SONRAKİ günlerin giriş ve sarfları üzerine eklenir.
 * Sayımı olmayan malzemede başlangıç 0'dır.
 */
export type StockRow = {
  materialId: number;
  baseQty: number;
  baseDate: Date | null;
  receipts: number;
  consumption: number;
  adjustment: number; // sayım farkı (artacak − azalacak)
  current: number;
};

export async function computeStock(warehouseId: number, asOf: Date): Promise<StockRow[]> {
  const [counts, receiptLines, consumptions, adjustments] = await Promise.all([
    db.stockCount.findMany({ where: { warehouseId, date: { lte: asOf } }, orderBy: { date: "asc" } }),
    db.stockReceiptLine.findMany({ where: { receipt: { warehouseId }, date: { lte: asOf } }, select: { materialId: true, date: true, quantity: true } }),
    db.productionOrderMaterial.findMany({
      where: { order: { warehouseId, status: "KAPANDI", date: { lte: asOf } }, actualQty: { not: null } },
      select: { materialId: true, actualQty: true, order: { select: { date: true } } },
    }),
    db.stockAdjustmentLine.findMany({
      where: { adjustment: { warehouseId, date: { lte: asOf } } },
      select: { materialId: true, increase: true, decrease: true, adjustment: { select: { date: true } } },
    }),
  ]);
  const rows = new Map<number, StockRow>();
  const get = (id: number) => {
    let r = rows.get(id);
    if (!r) rows.set(id, (r = { materialId: id, baseQty: 0, baseDate: null, receipts: 0, consumption: 0, adjustment: 0, current: 0 }));
    return r;
  };
  for (const c of counts) {
    const r = get(c.materialId); // tarih sırasıyla geldiği için en son sayım kalır
    r.baseQty = Number(c.quantity);
    r.baseDate = c.date;
  }
  const after = (r: StockRow, d: Date) => !r.baseDate || d.getTime() > r.baseDate.getTime();
  for (const l of receiptLines) {
    const r = get(l.materialId);
    if (after(r, l.date)) r.receipts += Number(l.quantity);
  }
  for (const c of consumptions) {
    const r = get(c.materialId);
    if (after(r, c.order.date)) r.consumption += Number(c.actualQty);
  }
  for (const a of adjustments) {
    const r = get(a.materialId);
    if (after(r, a.adjustment.date)) r.adjustment += Number(a.increase) - Number(a.decrease);
  }
  for (const r of rows.values()) r.current = r.baseQty + r.receipts - r.consumption + r.adjustment;
  return [...rows.values()];
}

// ---------------------------------------------------------------- Stok ekstresi

export type MovementKind = "SAYIM" | "GİRİŞ" | "ÜRETİM" | "SAYIM FARKI";

export type Movement = {
  date: Date;
  kind: MovementKind;
  description: string;
  href: string | null;
  in: number;
  out: number;
  /** SAYIM satırında: sayılan miktar (bakiye bu değere eşitlenir) */
  countQty?: number;
  unitPrice: number | null;
  balance: number;
};

// Aynı gün içinde sıra: girişler, üretim sarfı, sayım farkı; gün sonu sayımı en sonda
const ORDER: Record<MovementKind, number> = { GİRİŞ: 1, ÜRETİM: 2, "SAYIM FARKI": 3, SAYIM: 4 };

/**
 * Bir malzemenin depodaki tüm hareketleri, tarih sırasıyla ve yürüyen bakiyeyle.
 * Sayım / ilk mevcut gün sonu stoğudur: bakiye o miktara eşitlenir (aradaki fark satırda gösterilir).
 */
export async function materialMovements(warehouseId: number, materialId: number): Promise<Movement[]> {
  const [counts, receipts, consumptions, adjustments] = await Promise.all([
    db.stockCount.findMany({ where: { warehouseId, materialId } }),
    db.stockReceiptLine.findMany({
      where: { materialId, receipt: { warehouseId } },
      select: { date: true, quantity: true, unitPrice: true, receipt: { select: { id: true, fileName: true, note: true } } },
    }),
    db.productionOrderMaterial.findMany({
      where: { materialId, order: { warehouseId, status: "KAPANDI" }, actualQty: { not: null } },
      select: { actualQty: true, plannedQty: true, unitPrice: true, order: { select: { id: true, date: true } } },
    }),
    db.stockAdjustmentLine.findMany({
      where: { materialId, adjustment: { warehouseId } },
      select: { increase: true, decrease: true, unitPrice: true, adjustment: { select: { id: true, date: true, note: true } } },
    }),
  ]);
  const list: Omit<Movement, "balance">[] = [];
  for (const c of counts)
    list.push({ date: c.date, kind: "SAYIM", description: "Gün sonu sayımı / ilk mevcut", href: null, in: 0, out: 0, countQty: Number(c.quantity), unitPrice: null });
  for (const r of receipts)
    list.push({
      date: r.date,
      kind: "GİRİŞ",
      description: `Malzeme girişi #${r.receipt.id}${r.receipt.fileName ? ` (${r.receipt.fileName})` : r.receipt.note ? ` (${r.receipt.note})` : ""}`,
      href: `/girisler/${r.receipt.id}`,
      in: Number(r.quantity),
      out: 0,
      unitPrice: Number(r.unitPrice),
    });
  for (const c of consumptions)
    list.push({
      date: c.order.date,
      kind: "ÜRETİM",
      description: `Üretim emri #${c.order.id} fiili sarf (planlanan ${Number(c.plannedQty).toLocaleString("tr-TR", { maximumFractionDigits: 3 })})`,
      href: `/uretim/${c.order.id}`,
      in: 0,
      out: Number(c.actualQty),
      unitPrice: c.unitPrice != null ? Number(c.unitPrice) : null,
    });
  for (const a of adjustments) {
    const inc = Number(a.increase);
    const dec = Number(a.decrease);
    if (!inc && !dec) continue;
    list.push({
      date: a.adjustment.date,
      kind: "SAYIM FARKI",
      description: `Sayım farkı #${a.adjustment.id}${a.adjustment.note ? ` (${a.adjustment.note})` : ""}`,
      href: `/stok/fark/${a.adjustment.id}`,
      in: inc,
      out: dec,
      unitPrice: a.unitPrice != null ? Number(a.unitPrice) : null,
    });
  }
  list.sort((a, b) => a.date.getTime() - b.date.getTime() || ORDER[a.kind] - ORDER[b.kind]);
  let bal = 0;
  return list.map((m) => {
    if (m.kind === "SAYIM") {
      const diff = m.countQty! - bal;
      bal = m.countQty!;
      // sayımla eşitlenen fark, giriş/çıkış sütununda gösterilir
      return { ...m, in: diff > 0 ? diff : 0, out: diff < 0 ? -diff : 0, balance: bal };
    }
    bal += m.in - m.out;
    return { ...m, balance: bal };
  });
}
