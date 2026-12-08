/** Adları karşılaştırmaya uygun hale getirir: baştaki/sondaki ve çift boşlukları temizler. */
export function cleanName(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).replace(/\s+/g, " ").trim();
}

/** Türkçe büyük harfe çevirip temizler (eşleştirme anahtarı olarak). */
export function nameKey(v: unknown): string {
  return cleanName(v).toLocaleUpperCase("tr-TR");
}

/** "12,5" veya "1.234,50" gibi Türkçe yazılmış sayıları da okur. */
export function parseNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v).trim().replace(/[₺\s]|TL/gi, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) {
    // 1.234,50 -> 1234.50  |  1,234.50 -> 1234.50
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

/** Excel seri tarihini, Date nesnesini veya "GG.AA.YYYY" / "YYYY-AA-GG" metnini UTC gün başına çevirir. */
export function parseDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? null : new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  }
  if (typeof v === "number") {
    if (v < 1 || v > 100000) return null;
    return new Date(EXCEL_EPOCH + Math.round(v) * 86400000);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  m = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 1));
  return null;
}

/** Date -> "YYYY-AA-GG" (UTC) */
export function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function formatTL(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  return n.toLocaleString("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits }) + " ₺";
}

export function formatNum(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  return n.toLocaleString("tr-TR", { maximumFractionDigits: digits });
}

export function formatDateTR(d: Date | string): string {
  const x = typeof d === "string" ? new Date(d) : d;
  return x.toLocaleDateString("tr-TR", { timeZone: "UTC" });
}

export const GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
export const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
