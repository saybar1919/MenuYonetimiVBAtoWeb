import { db } from "@/lib/db";

/**
 * Depo stok durumu (bir tarih itibarıyla):
 *   mevcut = son sayım / ilk mevcut + o tarihten itibaren girişler − o tarihten itibaren kesinleşmiş sarflar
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
  current: number;
};

export async function computeStock(warehouseId: number, asOf: Date): Promise<StockRow[]> {
  const [counts, receiptLines, consumptions] = await Promise.all([
    db.stockCount.findMany({ where: { warehouseId, date: { lte: asOf } }, orderBy: { date: "asc" } }),
    db.stockReceiptLine.findMany({ where: { receipt: { warehouseId }, date: { lte: asOf } }, select: { materialId: true, date: true, quantity: true } }),
    db.productionOrderMaterial.findMany({
      where: { order: { warehouseId, status: "KAPANDI", date: { lte: asOf } }, actualQty: { not: null } },
      select: { materialId: true, actualQty: true, order: { select: { date: true } } },
    }),
  ]);
  const rows = new Map<number, StockRow>();
  const get = (id: number) => {
    let r = rows.get(id);
    if (!r) rows.set(id, (r = { materialId: id, baseQty: 0, baseDate: null, receipts: 0, consumption: 0, current: 0 }));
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
  for (const r of rows.values()) r.current = r.baseQty + r.receipts - r.consumption;
  return [...rows.values()];
}
