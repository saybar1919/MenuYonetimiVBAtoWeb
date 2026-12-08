import { db } from "@/lib/db";
import { loadMatcher } from "@/lib/material-match";
import { normalizeUnit } from "@/lib/units";
import { findCol, readTable } from "@/lib/price-import";
import { cleanName, nameKey, parseNumber } from "@/lib/text";

/**
 * Depo ilk mevcut / sayım dosyası (Excel veya CSV) aktarımı.
 * Sütunlar: "Stok Kodu" (veya "Malzeme Adı") ve "Miktar"; isteğe bağlı "Birim".
 * Birim, malzeme kartındaki alış birimiyse miktar çarpanla reçete birimine çevrilir (örn. 3 KOLİ × 12 = 36 KİLOGRAM).
 */
export type StockImportResult = { rowCount: number; saved: number; converted: number; unmatched: { code: string; name?: string }[]; errors: string[] };

export async function importStock(buffer: Buffer, fileName: string, warehouseId: number, date: Date): Promise<StockImportResult> {
  const table = await readTable(buffer, fileName);
  let headerIdx = -1;
  let cols = { code: -1, name: -1, qty: -1, unit: -1 };
  for (let i = 0; i < Math.min(10, table.length); i++) {
    const h = table[i].map((x) => nameKey(x));
    const code = findCol(h, ["STOK KODU", "MALZEME KODU", "ERP KODU", "KOD"]);
    const name = findCol(h, ["MALZEME ADI", "STOK ADI", "MALZEME"]);
    const qty = findCol(h, ["MİKTAR", "MEVCUT", "STOK MİKTARI", "SAYIM"]);
    if ((code >= 0 || name >= 0) && qty >= 0) {
      headerIdx = i;
      const unit = findCol(h, ["BİRİM"]);
      cols = { code, name: name === code ? -1 : name, qty, unit: unit === qty ? -1 : unit };
      break;
    }
  }
  if (headerIdx < 0) {
    return { rowCount: 0, saved: 0, converted: 0, unmatched: [], errors: ["Dosyada 'Stok Kodu' (veya 'Malzeme Adı') ve 'Miktar' başlıklı sütunlar bulunamadı."] };
  }
  const matcher = await loadMatcher();
  const res: StockImportResult = { rowCount: 0, saved: 0, converted: 0, unmatched: [], errors: [] };
  const latest = new Map<number, number>();
  for (let i = headerIdx + 1; i < table.length; i++) {
    const r = table[i];
    const code = cols.code >= 0 ? cleanName(r[cols.code]) : "";
    const name = cols.name >= 0 ? cleanName(r[cols.name]) : "";
    if (!code && !name) continue;
    res.rowCount++;
    const m = matcher.match(code, name);
    if (!m) {
      if (!res.unmatched.some((u) => u.code === code && u.name === name)) res.unmatched.push({ code, name });
      continue;
    }
    const q = parseNumber(r[cols.qty]);
    if (q === null || q < 0) {
      res.errors.push(`${i + 1}. satır (${code || name}): miktar okunamadı`);
      continue;
    }
    const unit = cols.unit >= 0 ? cleanName(r[cols.unit]) : "";
    const factor = Number(m.purchaseFactor) || 1;
    let qty = q;
    if (unit && m.purchaseUnit && normalizeUnit(unit) === normalizeUnit(m.purchaseUnit) && factor !== 1) {
      qty = q * factor;
      res.converted++;
    }
    latest.set(m.id, (latest.get(m.id) ?? 0) + qty); // aynı malzeme birden çok satırda ise toplanır
  }
  for (const [materialId, quantity] of latest) {
    await db.stockCount.upsert({
      where: { warehouseId_materialId_date: { warehouseId, materialId, date } },
      update: { quantity },
      create: { warehouseId, materialId, date, quantity },
    });
    res.saved++;
  }
  return res;
}
