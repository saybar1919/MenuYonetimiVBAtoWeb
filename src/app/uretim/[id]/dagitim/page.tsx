import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { computeRequirements, effectiveAllocation, ensureAllocations } from "@/lib/production";
import { formatDateTR, formatNum, formatTL } from "@/lib/text";
import { AllocationMatrix, type Col, type MRow } from "./matrix";

export default async function DagitimPage({ params }: PageProps<"/uretim/[id]/dagitim">) {
  const id = Number((await params).id);
  const order = await db.productionOrder.findUnique({ where: { id }, include: { materials: { include: { material: true } } } });
  if (!order) notFound();
  if (order.status === "TASLAK") {
    return (
      <div>
        <PageHeader back={{ href: `/uretim/${id}`, label: `Üretim emri #${id}` }} title="Sarf dağıtımı" />
        <p className="text-sm">Önce emri onaylayın ve gün sonu fiili sarfı girin.</p>
      </div>
    );
  }
  await ensureAllocations(id);
  const [allocs, { groups }] = await Promise.all([
    db.productionOrderAllocation.findMany({ where: { orderId: id }, include: { product: true } }),
    computeRequirements(id),
  ]);

  // Sütunlar: yemek (ürün + reçete)
  const colMap = new Map<string, Col>();
  for (const g of groups) colMap.set(g.key, { key: g.key, productId: g.productId, recipeId: g.recipeId, name: g.name, sub: `${g.library} · ${g.menus.join(", ")}`, portions: g.portions });
  for (const a of allocs) {
    const k = `${a.productId}|${a.recipeId}`;
    if (!colMap.has(k)) colMap.set(k, { key: k, productId: a.productId, recipeId: a.recipeId, name: a.product.name, sub: "", portions: 0 });
  }
  const cols = [...colMap.values()].sort((a, b) => a.name.localeCompare(b.name, "tr"));

  // Satırlar: emrin malzemeleri
  const rows: MRow[] = order.materials
    .sort((a, b) => (a.material.category ?? "").localeCompare(b.material.category ?? "", "tr") || a.material.name.localeCompare(b.material.name, "tr"))
    .map((m) => {
      const mine = allocs.filter((a) => a.materialId === m.materialId);
      return {
        materialId: m.materialId,
        name: m.material.name,
        unit: m.material.unit,
        actual: m.actualQty === null ? null : Number(m.actualQty),
        manual: mine.some((a) => a.allocatedQty !== null),
        cells: Object.fromEntries(
          mine.map((a) => [`${a.productId}|${a.recipeId}`, { planned: Number(a.plannedQty), allocated: a.allocatedQty === null ? null : Number(a.allocatedQty) }]),
        ),
      };
    });

  // Yemek bazında maliyet
  const price = new Map(order.materials.map((m) => [m.materialId, m.unitPrice === null ? 0 : Number(m.unitPrice)]));
  const dish = new Map(cols.map((c) => [c.key, { planned: 0, actual: 0 }]));
  let unallocatedCost = 0;
  for (const r of rows) {
    const p = price.get(r.materialId) ?? 0;
    const cells = Object.entries(r.cells).map(([key, v]) => ({ key, planned: v.planned, allocated: v.allocated }));
    const eff = effectiveAllocation(cells, r.actual);
    for (const c of cells) dish.get(c.key)!.planned += c.planned * p;
    for (const [key, q] of eff.byKey) dish.get(key)!.actual += q * p;
    unallocatedCost += eff.unallocated * p;
  }

  return (
    <div>
      <PageHeader
        back={{ href: `/uretim/${id}`, label: `Üretim emri #${id}` }}
        title={`Sarf dağıtımı · ${formatDateTR(order.date)}`}
        subtitle="Satırlarda malzemeler, sütunlarda yemekler. Depodan reçeteden farklı miktar çıkan malzemelerde farkı yemeklere dağıtarak sıfırlayın. Dağıtılmayan satırlar reçete paylarına göre orantılı dağıtılmış sayılır."
        actions={
          <Link href={`/uretim/${id}`} className="btn">
            Sarf girişine dön
          </Link>
        }
      />
      {order.materials.every((m) => m.actualQty === null) && (
        <p className="mb-3 text-sm text-amber-800">Henüz fiili sarf girilmemiş. Önce emrin sayfasında gün sonu depo çıkışlarını girin.</p>
      )}
      <AllocationMatrix orderId={id} cols={cols} rows={rows} editable={order.status === "ONAYLANDI"} />

      <h2 className="mt-8 mb-2 font-semibold">Yemek bazında maliyet</h2>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Yemek</th>
              <th>Kütüphane / menüler</th>
              <th className="text-right">Porsiyon</th>
              <th className="text-right">Reçete maliyeti</th>
              <th className="text-right">Fiili maliyet</th>
              <th className="text-right">Fark</th>
              <th className="text-right">Reçete porsiyon</th>
              <th className="text-right">Fiili porsiyon</th>
            </tr>
          </thead>
          <tbody>
            {cols.map((c) => {
              const d = dish.get(c.key)!;
              const diff = d.actual - d.planned;
              return (
                <tr key={c.key}>
                  <td className="font-medium">{c.name}</td>
                  <td className="text-xs text-stone-500">{c.sub}</td>
                  <td className="text-right tabular-nums">{formatNum(c.portions, 0)}</td>
                  <td className="text-right tabular-nums">{formatTL(d.planned)}</td>
                  <td className="text-right tabular-nums">{formatTL(d.actual)}</td>
                  <td className={`text-right tabular-nums ${diff > 0.005 ? "text-red-700" : diff < -0.005 ? "text-brand-700" : "text-stone-400"}`}>{formatTL(diff)}</td>
                  <td className="text-right tabular-nums">{c.portions ? formatTL(d.planned / c.portions) : "–"}</td>
                  <td className="text-right font-semibold tabular-nums">{c.portions ? formatTL(d.actual / c.portions) : "–"}</td>
                </tr>
              );
            })}
            {Math.abs(unallocatedCost) > 0.005 && (
              <tr className="bg-amber-50">
                <td colSpan={4} className="text-amber-800">
                  Yemeklere dağıtılmamış sarf (reçete dışı malzemeler veya sıfırlanmamış farklar)
                </td>
                <td className="text-right tabular-nums">{formatTL(unallocatedCost)}</td>
                <td colSpan={3}></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
