import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { cleanName, isoDay, nameKey, parseDate, parseNumber } from "@/lib/text";

/**
 * Logo'dan alınan "son alış fiyatı" raporunu (Excel veya CSV) içe aktarır.
 *
 * Beklenen sütunlar (başlık adları esnek, büyük/küçük harf önemsiz):
 *   - ERP kodu   : "Stok Kodu", "Malzeme Kodu", "ERP Kodu", "Kod"
 *   - Fiyat      : "Net Birim Fiyat", "Birim Fiyat", "Son Alış Fiyatı", "Fiyat"  (KDV hariç, iskontolar düşülmüş)
 *   - Tarih      : "Tarih", "Fiş Tarihi", "Alış Tarihi"   (yoksa ekranda seçilen tarih kullanılır)
 *   - Birim      : "Birim" (isteğe bağlı)
 *
 * Birim çevrimi: Malzeme kartında alış birimi tanımlıysa (örn. KOLİ = 12 KİLOGRAM),
 * dosyadaki birim bu alış birimiyse ya da dosyada birim sütunu yoksa fiyat çarpana bölünür.
 */

const CODE_HEADERS = ["STOK KODU", "MALZEME KODU", "MALZEME KARTI KODU", "ERP KODU", "KOD", "KODU", "STOK KOD"];
const PRICE_HEADERS = ["NET BİRİM FİYAT", "NET BİRİM FİYATI", "NET FİYAT", "BİRİM FİYAT", "BİRİM FİYATI", "SON ALIŞ FİYATI", "ALIŞ FİYATI", "FİYAT"];
const DATE_HEADERS = ["TARİH", "FİŞ TARİHİ", "FATURA TARİHİ", "ALIŞ TARİHİ", "SON ALIŞ TARİHİ", "İŞLEM TARİHİ"];
const UNIT_HEADERS = ["BİRİM", "BİRİM ADI", "BİRİM SETİ"];
const NAME_HEADERS = ["MALZEME ADI", "STOK ADI", "MALZEME AÇIKLAMASI", "AÇIKLAMA", "MALZEME"];

export type PriceRow = { line: number; code: string; name?: string; price: number; date: Date | null; unit: string | null };

export function findCol(header: string[], candidates: string[]): number {
  for (const c of candidates) {
    const i = header.indexOf(c);
    if (i >= 0) return i;
  }
  for (const c of candidates) {
    const i = header.findIndex((h) => h.includes(c));
    if (i >= 0) return i;
  }
  return -1;
}

function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delim = [";", "\t", ","].map((d) => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

export async function readTable(buffer: Buffer, fileName: string): Promise<unknown[][]> {
  if (/\.(csv|txt)$/i.test(fileName)) {
    let text = buffer.toString("utf8");
    if (text.includes("�")) text = new TextDecoder("windows-1254").decode(buffer); // Türkçe Windows kodlaması
    return parseCsv(text.replace(/^﻿/, ""));
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const rows: unknown[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals = (row.values as unknown[]).slice(1).map((c) => {
      if (c && typeof c === "object" && !(c instanceof Date)) {
        const o = c as Record<string, unknown>;
        if ("result" in o) return o.result;
        if ("text" in o) return o.text;
        if ("richText" in o) return (o.richText as { text: string }[]).map((t) => t.text).join("");
        return null;
      }
      return c;
    });
    rows.push(vals);
  });
  return rows;
}

export async function parsePriceFile(buffer: Buffer, fileName: string): Promise<{ rows: PriceRow[]; errors: string[] }> {
  const table = await readTable(buffer, fileName);
  const errors: string[] = [];
  // Başlık satırını bul: ilk 10 satırda kod ve fiyat sütunu olan satır
  let headerIdx = -1;
  let cols = { code: -1, price: -1, date: -1, unit: -1, name: -1 };
  for (let i = 0; i < Math.min(10, table.length); i++) {
    const header = table[i].map((h) => nameKey(h));
    const code = findCol(header, CODE_HEADERS);
    const price = findCol(header, PRICE_HEADERS);
    if (code >= 0 && price >= 0) {
      headerIdx = i;
      cols = { code, price, date: findCol(header, DATE_HEADERS), unit: findCol(header, UNIT_HEADERS), name: findCol(header, NAME_HEADERS) };
      if (cols.unit === price) cols.unit = -1;
      break;
    }
  }
  if (headerIdx < 0) {
    return { rows: [], errors: ["Dosyada 'Stok Kodu' ve 'Fiyat' başlıklı sütunlar bulunamadı. Örnek şablonu indirip ona göre hazırlayabilirsiniz."] };
  }
  const rows: PriceRow[] = [];
  for (let i = headerIdx + 1; i < table.length; i++) {
    const r = table[i];
    const code = cleanName(r[cols.code]);
    if (!code) continue;
    const price = parseNumber(r[cols.price]);
    if (price === null || price < 0) {
      errors.push(`${i + 1}. satır (${code}): fiyat okunamadı`);
      continue;
    }
    const date = cols.date >= 0 ? parseDate(r[cols.date]) : null;
    if (cols.date >= 0 && r[cols.date] && !date) errors.push(`${i + 1}. satır (${code}): tarih okunamadı, seçilen tarih kullanılacak`);
    rows.push({
      line: i + 1,
      code,
      name: cols.name >= 0 ? cleanName(r[cols.name]) || undefined : undefined,
      price,
      date,
      unit: cols.unit >= 0 ? cleanName(r[cols.unit]) || null : null,
    });
  }
  return { rows, errors };
}

export type PriceImportResult = {
  importId: number;
  rowCount: number;
  matched: number;
  unmatched: { code: string; name?: string }[];
  converted: number;
  errors: string[];
};

export async function importPrices(buffer: Buffer, fileName: string, defaultDate: Date): Promise<PriceImportResult> {
  const { rows, errors } = await parsePriceFile(buffer, fileName);
  const materials = await db.material.findMany({ where: { erpCode: { not: null } } });
  const byCode = new Map(materials.map((m) => [nameKey(m.erpCode), m]));

  const record = await db.priceImport.create({ data: { fileName, rowCount: rows.length, matchedCount: 0 } });
  const unmatched: { code: string; name?: string }[] = [];
  let matched = 0;
  let converted = 0;
  // Aynı malzeme + tarih için dosyada birden çok satır varsa sonuncusu geçerli olur.
  const latest = new Map<string, { materialId: number; date: Date; unitPrice: number; raw: number; unit: string | null }>();
  for (const r of rows) {
    const m = byCode.get(nameKey(r.code));
    if (!m) {
      if (!unmatched.some((u) => u.code === r.code)) unmatched.push({ code: r.code, name: r.name });
      continue;
    }
    const factor = Number(m.purchaseFactor) || 1;
    const isPurchaseUnit = m.purchaseUnit && (r.unit === null || nameKey(r.unit) === nameKey(m.purchaseUnit));
    const unitPrice = isPurchaseUnit && factor !== 1 ? r.price / factor : r.price;
    if (isPurchaseUnit && factor !== 1) converted++;
    const date = r.date ?? defaultDate;
    latest.set(`${m.id}|${isoDay(date)}`, { materialId: m.id, date, unitPrice, raw: r.price, unit: r.unit ?? (isPurchaseUnit ? m.purchaseUnit : m.unit) });
  }
  for (const p of latest.values()) {
    await db.materialPrice.upsert({
      where: { materialId_date: { materialId: p.materialId, date: p.date } },
      update: { unitPrice: p.unitPrice, rawPrice: p.raw, rawUnit: p.unit, source: "DOSYA", importId: record.id },
      create: { materialId: p.materialId, date: p.date, unitPrice: p.unitPrice, rawPrice: p.raw, rawUnit: p.unit, source: "DOSYA", importId: record.id },
    });
    matched++;
  }
  await db.priceImport.update({ where: { id: record.id }, data: { matchedCount: matched, unmatched } });
  return { importId: record.id, rowCount: rows.length, matched, unmatched, converted, errors };
}
