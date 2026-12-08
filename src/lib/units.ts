/** Malzeme birimleri: kartlarda yalnız bu listeden seçilir. */
export const UNITS = ["KİLOGRAM", "GRAM", "LİTRE", "ADET", "PAKET", "KOLİ", "KASA", "BAĞ", "KUTU", "ŞİŞE", "TENEKE", "ÇUVAL", "PORSİYON"] as const;

const ALIASES: Record<string, string> = {
  KG: "KİLOGRAM",
  KGM: "KİLOGRAM",
  KİLO: "KİLOGRAM",
  KILO: "KİLOGRAM",
  KILOGRAM: "KİLOGRAM",
  GR: "GRAM",
  G: "GRAM",
  LT: "LİTRE",
  L: "LİTRE",
  LITRE: "LİTRE",
  LİT: "LİTRE",
  AD: "ADET",
  ADT: "ADET",
  PKT: "PAKET",
  KL: "KOLİ",
  KOLI: "KOLİ",
  PRS: "PORSİYON",
  PORSIYON: "PORSİYON",
  ŞİŞ: "ŞİŞE",
};

/** Yazım farklarını standart birime çevirir (örn. "kg" → "KİLOGRAM"). Bilinmeyen birim büyük harfle aynen döner. */
export function normalizeUnit(u: unknown): string {
  const s = String(u ?? "")
    .trim()
    .replace(/\.$/, "")
    .toLocaleUpperCase("tr-TR");
  return ALIASES[s] ?? s;
}

export function isKnownUnit(u: string): boolean {
  return (UNITS as readonly string[]).includes(u);
}
