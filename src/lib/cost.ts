import { db } from "@/lib/db";

/**
 * Maliyet hesabı
 *
 * - Malzemenin bir gündeki fiyatı: o tarihe kadarki (o gün dahil) en son alış fiyatı.
 * - Ürün porsiyon maliyeti: Σ (reçete miktarı × malzemenin o günkü birim fiyatı).
 * - Ürünün reçetesi menünün kütüphanesinde, yoksa üst kütüphanelerde aranır.
 */

export type PriceBook = Map<number, { t: number; price: number }[]>;

/** Verilen malzemelerin `upTo` tarihine kadarki tüm fiyatlarını yükler. */
export async function loadPriceBook(materialIds: number[], upTo: Date): Promise<PriceBook> {
  const book: PriceBook = new Map();
  if (materialIds.length === 0) return book;
  const rows = await db.materialPrice.findMany({
    where: { materialId: { in: materialIds }, date: { lte: upTo } },
    orderBy: [{ materialId: "asc" }, { date: "asc" }],
    select: { materialId: true, date: true, unitPrice: true },
  });
  for (const r of rows) {
    let list = book.get(r.materialId);
    if (!list) book.set(r.materialId, (list = []));
    list.push({ t: r.date.getTime(), price: Number(r.unitPrice) });
  }
  return book;
}

/** Malzemenin `date` günündeki fiyatı (o güne kadarki son fiyat). Fiyat yoksa null. */
export function priceAt(book: PriceBook, materialId: number, date: Date): number | null {
  const list = book.get(materialId);
  if (!list || list.length === 0) return null;
  const t = date.getTime();
  let lo = 0,
    hi = list.length - 1,
    found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found >= 0 ? list[found].price : null;
}

/** Kütüphane zinciri: [kütüphane, üst kütüphane, onun üstü, ...] */
export async function libraryChain(libraryId: number): Promise<number[]> {
  const all = await db.recipeLibrary.findMany({ select: { id: true, parentId: true } });
  const parentOf = new Map(all.map((l) => [l.id, l.parentId]));
  const chain: number[] = [];
  let cur: number | null | undefined = libraryId;
  while (cur && !chain.includes(cur)) {
    chain.push(cur);
    cur = parentOf.get(cur);
  }
  return chain;
}

export type ResolvedRecipe = {
  id: number;
  productId: number;
  libraryId: number;
  libraryName: string;
  inherited: boolean; // reçete üst kütüphaneden geliyorsa true
  portionGram: number | null;
  energy: number | null;
  protein: number | null;
  fat: number | null;
  carb: number | null;
  lines: { materialId: number; materialName: string; quantity: number }[];
};

/** Ürünlerin, verilen kütüphanede geçerli olan reçetelerini bulur. */
export async function resolveRecipes(productIds: number[], libraryId: number): Promise<Map<number, ResolvedRecipe>> {
  const result = new Map<number, ResolvedRecipe>();
  if (productIds.length === 0) return result;
  const chain = await libraryChain(libraryId);
  const recipes = await db.recipe.findMany({
    where: { productId: { in: productIds }, libraryId: { in: chain } },
    include: {
      library: { select: { name: true } },
      lines: { include: { material: { select: { name: true } } }, orderBy: { sort: "asc" } },
    },
  });
  const rank = new Map(chain.map((id, i) => [id, i]));
  recipes.sort((a, b) => rank.get(a.libraryId)! - rank.get(b.libraryId)!);
  for (const r of recipes) {
    if (result.has(r.productId)) continue;
    result.set(r.productId, {
      id: r.id,
      productId: r.productId,
      libraryId: r.libraryId,
      libraryName: r.library.name,
      inherited: r.libraryId !== libraryId,
      portionGram: num(r.portionGram),
      energy: num(r.energy),
      protein: num(r.protein),
      fat: num(r.fat),
      carb: num(r.carb),
      lines: r.lines.map((l) => ({ materialId: l.materialId, materialName: l.material.name, quantity: Number(l.quantity) })),
    });
  }
  return result;
}

export type PortionCost = { cost: number; missing: string[] };

/** Reçetenin `date` günündeki porsiyon maliyeti ve fiyatı bulunamayan malzemeler. */
export function portionCost(recipe: Pick<ResolvedRecipe, "lines">, date: Date, book: PriceBook): PortionCost {
  let cost = 0;
  const missing: string[] = [];
  for (const l of recipe.lines) {
    const p = priceAt(book, l.materialId, date);
    if (p === null) {
      if (l.quantity > 0) missing.push(l.materialName);
      continue;
    }
    cost += l.quantity * p;
  }
  return { cost, missing };
}

/** Porsiyon başına besin değerleri (100 g değerleri × porsiyon gramı / 100) */
export function portionNutrition(r: Pick<ResolvedRecipe, "portionGram" | "energy" | "protein" | "fat" | "carb">) {
  const f = (r.portionGram ?? 0) / 100;
  return {
    energy: (r.energy ?? 0) * f,
    protein: (r.protein ?? 0) * f,
    fat: (r.fat ?? 0) * f,
    carb: (r.carb ?? 0) * f,
  };
}

export function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Menü maliyeti özeti:
 *  günlük maliyet = Σ (çeşidin porsiyon maliyeti × günün tahmini üretim sayısı)
 *  toplam maliyet = Σ günlük maliyet
 *  toplam porsiyon = Σ günlük tahmini üretim sayısı
 *  ortalama porsiyon maliyeti = toplam maliyet ÷ toplam porsiyon
 */
export function summarize(days: { count: number; portionCostSum: number }[]) {
  let totalCost = 0;
  let totalPortions = 0;
  for (const d of days) {
    totalCost += d.portionCostSum * d.count;
    totalPortions += d.count;
  }
  return { totalCost, totalPortions, avgPortionCost: totalPortions > 0 ? totalCost / totalPortions : 0 };
}
