import { db } from "@/lib/db";
import { loadPriceBook, portionCost, portionNutrition, resolveRecipes, summarize } from "@/lib/cost";
import { isoDay } from "@/lib/text";

export type CellInfo = {
  productId: number;
  cost: number | null; // porsiyon maliyeti (reçete yoksa null)
  missing: string[]; // fiyatı olmayan malzemeler
  noRecipe: boolean;
  inheritedFrom: string | null;
  energy: number;
};

export type PlanDay = {
  date: string;
  count: number;
  cells: Record<number, CellInfo>;
  portionCost: number; // günün porsiyon maliyeti (çeşitlerin toplamı)
  totalCost: number; // porsiyon maliyeti × tahmini üretim
  energy: number;
};

/** Bir menünün [start, end] aralığındaki planını ve maliyetlerini hesaplar. */
export async function loadPlan(menuId: number, start: Date, end: Date) {
  const menu = await db.menu.findUniqueOrThrow({
    where: { id: menuId },
    include: { library: true, slots: { orderBy: { sort: "asc" }, include: { category: true } } },
  });
  const stored = await db.menuDay.findMany({
    where: { menuId, date: { gte: start, lte: end } },
    include: { items: true },
  });
  const byDate = new Map(stored.map((d) => [isoDay(d.date), d]));
  const productIds = [...new Set(stored.flatMap((d) => d.items.map((i) => i.productId)))];
  const recipes = await resolveRecipes(productIds, menu.libraryId);
  const materialIds = [...new Set([...recipes.values()].flatMap((r) => r.lines.map((l) => l.materialId)))];
  const book = await loadPriceBook(materialIds, end);

  const days: PlanDay[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += 86400000) {
    const date = new Date(t);
    const key = isoDay(date);
    const d = byDate.get(key);
    const cells: Record<number, CellInfo> = {};
    let pc = 0;
    let energy = 0;
    for (const item of d?.items ?? []) {
      const r = recipes.get(item.productId);
      if (!r || r.lines.length === 0) {
        cells[item.slotId] = {
          productId: item.productId,
          cost: null,
          missing: [],
          noRecipe: true,
          inheritedFrom: r?.inherited ? r.libraryName : null,
          energy: r ? portionNutrition(r).energy : 0,
        };
        energy += cells[item.slotId].energy;
        continue;
      }
      const c = portionCost(r, date, book);
      const e = portionNutrition(r).energy;
      cells[item.slotId] = { productId: item.productId, cost: c.cost, missing: c.missing, noRecipe: false, inheritedFrom: r.inherited ? r.libraryName : null, energy: e };
      pc += c.cost;
      energy += e;
    }
    const count = d?.estimatedCount ?? 0;
    days.push({ date: key, count, cells, portionCost: pc, totalCost: pc * count, energy });
  }

  const summary = summarize(days.map((d) => ({ count: d.count, portionCostSum: d.portionCost })));
  const bySlot = menu.slots.map((s) => {
    let cost = 0;
    let servings = 0;
    for (const d of days) {
      const c = d.cells[s.id];
      if (!c) continue;
      cost += (c.cost ?? 0) * d.count;
      servings += d.count;
    }
    return { slotId: s.id, label: s.label, totalCost: cost, servings, avg: servings ? cost / servings : 0 };
  });
  const warnings = {
    noRecipe: new Set(days.flatMap((d) => Object.values(d.cells).filter((c) => c.noRecipe).map((c) => c.productId))).size,
    missingPrice: new Set(days.flatMap((d) => Object.values(d.cells).flatMap((c) => c.missing))),
  };
  return { menu, days, summary, bySlot, warnings };
}
