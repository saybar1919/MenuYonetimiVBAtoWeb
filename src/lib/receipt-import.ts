import { db } from "@/lib/db";
import { findCol, readTable } from "@/lib/price-import";
import { cleanName, isoDay, nameKey, parseDate, parseNumber } from "@/lib/text";

/**
 * Logo'dan hazırlanan malzeme giriş pivot tablosunu okur (Excel/CSV).
 * Sütunlar (başlıklar esnek): Malzeme/Stok Kodu, Malzeme Adı, Tarih (isteğe bağlı), Miktar, Birim (isteğe bağlı),
 * Birim Fiyat, Tutar. Fiyat ve tutardan biri eksikse diğerinden hesaplanır. KDV hariç değerler beklenir.
 * "Toplam" / "Genel Toplam" satırları atlanır.
 */
export type ReceiptPreviewRow = {
  line: number;
  code: string;
  name: string;
  materialId: number | null;
  materialName: string | null;
  unit: string | null; // malzemenin reçete birimi
  date: string; // YYYY-AA-GG
  quantity: number; // reçete biriminde
  unitPrice: number; // reçete birimi başına
  amount: number;
  rawQty: number;
  rawUnit: string | null;
  rawPrice: number;
  converted: boolean;
  warning: string | null;
};

export async function parseReceiptFile(buffer: Buffer, fileName: string, defaultDate: Date) {
  const table = await readTable(buffer, fileName);
  let headerIdx = -1;
  let c = { code: -1, name: -1, date: -1, qty: -1, unit: -1, price: -1, amount: -1 };
  for (let i = 0; i < Math.min(15, table.length); i++) {
    const h = table[i].map((x) => nameKey(x));
    const qty = findCol(h, ["MİKTAR", "MIKTAR", "GİRİŞ MİKTARI", "TOPLAM MİKTAR"]);
    const code = findCol(h, ["MALZEME KODU", "STOK KODU", "MALZEME KARTI KODU", "ERP KODU", "KOD"]);
    const name = findCol(h, ["MALZEME ADI", "STOK ADI", "MALZEME AÇIKLAMASI", "AÇIKLAMA", "MALZEME"]);
    if (qty >= 0 && (code >= 0 || name >= 0)) {
      headerIdx = i;
      c = {
        code,
        name: name === code ? -1 : name,
        date: findCol(h, ["TARİH", "FİŞ TARİHİ", "FATURA TARİHİ", "İŞLEM TARİHİ"]),
        qty,
        unit: findCol(h, ["BİRİM", "BİRİM ADI"]),
        price: findCol(h, ["NET BİRİM FİYAT", "BİRİM FİYAT", "BİRİM FİYATI", "ORT. BİRİM FİYAT", "ORTALAMA FİYAT", "FİYAT"]),
        amount: findCol(h, ["NET TUTAR", "TOPLAM TUTAR", "TUTAR", "TOPLAM"]),
      };
      if (c.unit === c.price) c.unit = -1;
      if (c.amount === c.qty) c.amount = -1;
      break;
    }
  }
  if (headerIdx < 0) {
    return {
      rows: [] as ReceiptPreviewRow[],
      errors: ["Dosyada 'Malzeme Kodu' (veya 'Malzeme Adı') ve 'Miktar' başlıklı sütunlar bulunamadı. Pivot tablonun başlık satırının dosyada olduğundan emin olun."],
    };
  }
  if (c.price < 0 && c.amount < 0) return { rows: [], errors: ["Dosyada 'Birim Fiyat' veya 'Tutar' sütunu bulunamadı."] };

  const materials = await db.material.findMany();
  const byCode = new Map(materials.filter((m) => m.erpCode).map((m) => [nameKey(m.erpCode), m]));
  const byName = new Map(materials.map((m) => [nameKey(m.name), m]));
  const rows: ReceiptPreviewRow[] = [];
  const errors: string[] = [];
  for (let i = headerIdx + 1; i < table.length; i++) {
    const r = table[i];
    const code = c.code >= 0 ? cleanName(r[c.code]) : "";
    const name = c.name >= 0 ? cleanName(r[c.name]) : "";
    if (!code && !name) continue;
    if (/TOPLAM/i.test(nameKey(code)) || /TOPLAM/i.test(nameKey(name))) continue;
    const rawQty = parseNumber(r[c.qty]);
    if (rawQty === null || rawQty === 0) continue;
    let rawPrice = c.price >= 0 ? parseNumber(r[c.price]) : null;
    let amount = c.amount >= 0 ? parseNumber(r[c.amount]) : null;
    if (rawPrice === null && amount !== null) rawPrice = amount / rawQty;
    if (amount === null && rawPrice !== null) amount = rawPrice * rawQty;
    if (rawPrice === null || amount === null) {
      errors.push(`${i + 1}. satır (${code || name}): fiyat/tutar okunamadı`);
      continue;
    }
    let warning: string | null = null;
    if (Math.abs(rawPrice * rawQty - amount) > Math.max(1, Math.abs(amount) * 0.01)) warning = "miktar × birim fiyat tutarı tutmuyor";
    const date = (c.date >= 0 ? parseDate(r[c.date]) : null) ?? defaultDate;
    const m = (code && byCode.get(nameKey(code))) || (name && byName.get(nameKey(name))) || null;
    const rawUnit = c.unit >= 0 ? cleanName(r[c.unit]) || null : null;
    let quantity = rawQty;
    let unitPrice = rawPrice;
    let converted = false;
    if (m && m.purchaseUnit && Number(m.purchaseFactor) !== 1 && (rawUnit === null || nameKey(rawUnit) === nameKey(m.purchaseUnit))) {
      const f = Number(m.purchaseFactor);
      quantity = rawQty * f;
      unitPrice = rawPrice / f;
      converted = true;
    }
    rows.push({
      line: i + 1,
      code,
      name,
      materialId: m?.id ?? null,
      materialName: m?.name ?? null,
      unit: m?.unit ?? null,
      date: isoDay(date),
      quantity,
      unitPrice,
      amount,
      rawQty,
      rawUnit,
      rawPrice,
      converted,
      warning,
    });
  }
  return { rows, errors };
}
