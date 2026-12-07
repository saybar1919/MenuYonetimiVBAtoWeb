import { db } from "@/lib/db";

/** Tüm malzemelerin bugünkü (en son) birim fiyatı */
export async function currentPrices(): Promise<Map<number, { price: number; date: Date }>> {
  const rows = await db.materialPrice.findMany({
    where: { date: { lte: new Date() } },
    distinct: ["materialId"],
    orderBy: [{ materialId: "asc" }, { date: "desc" }],
    select: { materialId: true, unitPrice: true, date: true },
  });
  return new Map(rows.map((r) => [r.materialId, { price: Number(r.unitPrice), date: r.date }]));
}

export async function categoriesWithTypes() {
  return db.category.findMany({ orderBy: { sort: "asc" }, include: { types: { orderBy: { name: "asc" } } } });
}

/** Kütüphaneleri ağaç sırasıyla, girintili adlarıyla döndürür. */
export async function librariesTree() {
  const libs = await db.recipeLibrary.findMany({ orderBy: { name: "asc" } });
  const out: { id: number; name: string; parentId: number | null; depth: number; label: string }[] = [];
  const walk = (parentId: number | null, depth: number) => {
    for (const l of libs.filter((x) => x.parentId === parentId)) {
      out.push({ id: l.id, name: l.name, parentId: l.parentId, depth, label: `${"— ".repeat(depth)}${l.name}` });
      walk(l.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
