import { db } from "@/lib/db";
import { nameKey } from "@/lib/text";

/**
 * Dosyadaki bir satırı malzeme kartına eşler. Kural: yalnız KOD ile.
 *  1. Satırdaki kod = kartın malzeme kodu
 *  2. Satırdaki kod daha önce bir karta bağlanmış (MaterialAlias "KOD:")
 *  3. Satırda kod yoksa, ad daha önce bir karta bağlanmış (MaterialAlias "AD:")
 * Kart adına göre tahmin yapılmaz; eşleşmeyen satır kullanıcıya bağlatılır.
 */
export type MatchedMaterial = { id: number; name: string; unit: string; erpCode: string | null; purchaseUnit: string | null; purchaseFactor: unknown };

export const aliasKey = (kind: "KOD" | "AD", v: string) => `${kind}:${nameKey(v)}`;

export async function loadMatcher() {
  const [materials, aliases] = await Promise.all([
    db.material.findMany({ select: { id: true, name: true, unit: true, erpCode: true, purchaseUnit: true, purchaseFactor: true } }),
    db.materialAlias.findMany({ select: { key: true, materialId: true } }),
  ]);
  const byId = new Map(materials.map((m) => [m.id, m]));
  const byCode = new Map(materials.filter((m) => m.erpCode).map((m) => [nameKey(m.erpCode), m]));
  const alias = new Map(aliases.map((a) => [a.key, byId.get(a.materialId)!]));
  return {
    match(code: string | null | undefined, name: string | null | undefined): MatchedMaterial | null {
      if (code) return byCode.get(nameKey(code)) ?? alias.get(aliasKey("KOD", code)) ?? null;
      if (name) return alias.get(aliasKey("AD", name)) ?? null;
      return null;
    },
  };
}

/** Eşleşmeyen bir dosya satırını karta bağlar (kod varsa kod, yoksa ad hatırlanır). */
export async function rememberAlias(code: string | null | undefined, name: string | null | undefined, materialId: number) {
  const key = code ? aliasKey("KOD", code) : name ? aliasKey("AD", name) : null;
  if (!key) return;
  await db.materialAlias.upsert({ where: { key }, update: { materialId }, create: { key, materialId } });
}
