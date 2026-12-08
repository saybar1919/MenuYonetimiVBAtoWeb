import { db } from "@/lib/db";
import { loadPriceBook, priceAt, resolveRecipes } from "@/lib/cost";

export const STATUS_LABEL: Record<string, string> = {
  TASLAK: "Taslak",
  ONAYLANDI: "Onaylandı – depoya gönderildi",
  KAPANDI: "Kesinleşti",
};

export type Requirement = {
  materialId: number;
  code: string | null;
  name: string;
  category: string | null;
  unit: string;
  purchaseUnit: string | null;
  purchaseFactor: number;
  qty: number;
  price: number | null;
};

/**
 * Üretim emrinin hammadde ihtiyacı: her yemek için (menünün kitabındaki reçete) × gerçek üretim sayısı,
 * malzeme bazında toplanır.
 */
export async function computeRequirements(orderId: number) {
  const order = await db.productionOrder.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: { include: { menu: true, product: true } } },
  });
  const byLibrary = new Map<number, number[]>();
  for (const it of order.items) {
    const list = byLibrary.get(it.menu.libraryId) ?? [];
    list.push(it.productId);
    byLibrary.set(it.menu.libraryId, list);
  }
  const recipesByLib = new Map<number, Awaited<ReturnType<typeof resolveRecipes>>>();
  for (const [libId, pids] of byLibrary) recipesByLib.set(libId, await resolveRecipes([...new Set(pids)], libId));

  const qty = new Map<number, number>();
  const missing: { product: string; menu: string }[] = [];
  // Yemek grupları: aynı ürün + aynı reçete (farklı menülerde olsa da mutfakta birlikte pişer)
  const groups = new Map<string, DishGroup>();
  const cells = new Map<string, { materialId: number; productId: number; recipeId: number; qty: number }>();
  for (const it of order.items) {
    if (it.portions <= 0) continue;
    const r = recipesByLib.get(it.menu.libraryId)?.get(it.productId);
    if (!r || r.lines.length === 0) {
      missing.push({ product: it.product.name, menu: it.menu.name });
      continue;
    }
    const gk = `${it.productId}|${r.id}`;
    const g = groups.get(gk) ?? { key: gk, productId: it.productId, recipeId: r.id, name: it.product.name, library: r.libraryName, portions: 0, menus: [] };
    g.portions += it.portions;
    if (!g.menus.includes(it.menu.name)) g.menus.push(it.menu.name);
    groups.set(gk, g);
    for (const l of r.lines) {
      qty.set(l.materialId, (qty.get(l.materialId) ?? 0) + l.quantity * it.portions);
      const ck = `${l.materialId}|${gk}`;
      const c = cells.get(ck) ?? { materialId: l.materialId, productId: it.productId, recipeId: r.id, qty: 0 };
      c.qty += l.quantity * it.portions;
      cells.set(ck, c);
    }
  }
  const ids = [...qty.keys()];
  const [materials, book] = await Promise.all([db.material.findMany({ where: { id: { in: ids } } }), loadPriceBook(ids, order.date)]);
  const reqs: Requirement[] = materials
    .map((m) => ({
      materialId: m.id,
      code: m.erpCode,
      name: m.name,
      category: m.category,
      unit: m.unit,
      purchaseUnit: m.purchaseUnit,
      purchaseFactor: Number(m.purchaseFactor) || 1,
      qty: qty.get(m.id) ?? 0,
      price: priceAt(book, m.id, order.date),
    }))
    .sort((a, b) => (a.category ?? "").localeCompare(b.category ?? "", "tr") || a.name.localeCompare(b.name, "tr"));
  const cost = reqs.reduce((s, r) => s + r.qty * (r.price ?? 0), 0);
  return {
    requirements: reqs,
    missing,
    cost,
    people: peopleCount(order.items),
    groups: [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "tr")),
    cells: [...cells.values()],
  };
}

export type DishGroup = { key: string; productId: number; recipeId: number; name: string; library: string; portions: number; menus: string[] };

/**
 * Bir malzeme satırının yemeklere fiili dağılımı.
 * - Operatör elle dağıttıysa (herhangi bir hücre dolu) girilen miktarlar geçerlidir.
 * - Dağıtmadıysa fiili miktar, reçeteden gelen planlanan paylara göre orantılı dağıtılır.
 * - Planlanan payı olmayan (reçete dışı) malzeme elle dağıtılmadıysa "dağıtılmamış" kalır.
 */
export function effectiveAllocation(
  cells: { key: string; planned: number; allocated: number | null }[],
  actual: number | null,
): { byKey: Map<string, number>; unallocated: number; manual: boolean } {
  const byKey = new Map<string, number>();
  const manual = cells.some((c) => c.allocated !== null);
  const plannedSum = cells.reduce((s, c) => s + c.planned, 0);
  if (manual) {
    for (const c of cells) byKey.set(c.key, c.allocated ?? 0);
  } else if (actual === null) {
    for (const c of cells) byKey.set(c.key, c.planned);
  } else if (plannedSum > 0) {
    for (const c of cells) byKey.set(c.key, (c.planned / plannedSum) * actual);
  }
  const total = [...byKey.values()].reduce((s, v) => s + v, 0);
  const unallocated = (actual ?? plannedSum) - total;
  return { byKey, unallocated, manual };
}

/** Kişi sayısı: her menünün en yüksek yemek porsiyonu toplanır (bir menüde her kişi bir tabldot alır). */
export function peopleCount(items: { menuId: number; portions: number }[]): number {
  const max = new Map<number, number>();
  for (const i of items) max.set(i.menuId, Math.max(max.get(i.menuId) ?? 0, i.portions));
  return [...max.values()].reduce((s, n) => s + n, 0);
}

/** Kaydedilmiş (onaylanmış) emir satırlarından planlanan ve fiili maliyet özeti */
export function costSummary(materials: { plannedQty: unknown; actualQty: unknown; unitPrice: unknown }[], people: number) {
  let planned = 0;
  let actual = 0;
  let actualEntered = 0;
  for (const m of materials) {
    const p = Number(m.unitPrice ?? 0);
    planned += Number(m.plannedQty) * p;
    if (m.actualQty !== null && m.actualQty !== undefined) {
      actual += Number(m.actualQty) * p;
      actualEntered++;
    }
  }
  return {
    planned,
    actual,
    actualEntered,
    plannedPerPerson: people ? planned / people : 0,
    actualPerPerson: people ? actual / people : 0,
  };
}

/** Bu özellikten önce onaylanmış emirler için planlanan dağıtım satırlarını oluşturur. */
export async function ensureAllocations(orderId: number) {
  const count = await db.productionOrderAllocation.count({ where: { orderId } });
  if (count > 0) return;
  const { cells } = await computeRequirements(orderId);
  await db.productionOrderAllocation.createMany({
    data: cells.map((c) => ({ orderId, materialId: c.materialId, productId: c.productId, recipeId: c.recipeId, plannedQty: c.qty })),
    skipDuplicates: true,
  });
}
