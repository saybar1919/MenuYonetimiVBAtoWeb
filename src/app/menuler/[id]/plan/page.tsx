import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { libraryChain } from "@/lib/cost";
import { loadPlan } from "@/lib/plan";
import { PageHeader, Stat } from "@/components/ui";
import { AYLAR, formatNum, formatTL } from "@/lib/text";
import { PlanGrid } from "./grid";

export default async function PlanPage({ params, searchParams }: PageProps<"/menuler/[id]/plan">) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const now = new Date();
  const m = String(sp.ay ?? "").match(/^(\d{4})-(\d{2})$/);
  const year = m ? Number(m[1]) : now.getUTCFullYear();
  const month = m ? Number(m[2]) - 1 : now.getUTCMonth();
  const start = new Date(Date.UTC(year, month, 1));
  const end = new Date(Date.UTC(year, month + 1, 0));

  const exists = await db.menu.findUnique({ where: { id }, select: { id: true } });
  if (!exists) notFound();
  const { menu, days, summary, bySlot, warnings } = await loadPlan(id, start, end);

  // Her çeşit için seçilebilecek ürünler (çeşidin kategorisine göre)
  const products = await db.product.findMany({
    where: { OR: [{ active: true }, { menuItems: { some: { menuDay: { menuId: id, date: { gte: start, lte: end } } } } }] },
    select: { id: true, name: true, categoryId: true },
    orderBy: { name: "asc" },
  });
  // Menünün reçete kitabında reçetesi olan yemekler önce; olmayanlar listenin sonunda işaretli
  const chain = await libraryChain(menu.libraryId);
  const inBook = new Set(
    (await db.recipe.findMany({ where: { libraryId: { in: chain } }, select: { productId: true } })).map((r) => r.productId),
  );
  const optionsBySlot: Record<number, { id: number; name: string }[]> = {};
  for (const s of menu.slots) {
    const list = products.filter((p) => !s.categoryId || p.categoryId === s.categoryId);
    optionsBySlot[s.id] = [
      ...list.filter((p) => inBook.has(p.id)).map((p) => ({ id: p.id, name: p.name })),
      ...list.filter((p) => !inBook.has(p.id)).map((p) => ({ id: p.id, name: `${p.name} (bu kitapta reçetesi yok)` })),
    ];
  }
  const names: Record<number, string> = Object.fromEntries(products.map((p) => [p.id, p.name]));

  const ym = (y: number, mo: number) => {
    const d = new Date(Date.UTC(y, mo, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };

  return (
    <div>
      <PageHeader
        back={{ href: `/menuler/${menu.id}`, label: "Menü ayarları" }}
        title={menu.name}
        subtitle={
          <>
            Reçete kitabı: <b>{menu.library.name}</b>. Birim fiyat: malzemenin o güne kadarki son alış fiyatı.
          </>
        }
        actions={
          <div className="flex items-center gap-2">
            <Link className="btn" href={`?ay=${ym(year, month - 1)}`}>
              ←
            </Link>
            <form className="flex items-center gap-1">
              <input type="month" name="ay" defaultValue={ym(year, month)} className="input w-40" />
              <button className="btn">Git</button>
            </form>
            <Link className="btn" href={`?ay=${ym(year, month + 1)}`}>
              →
            </Link>
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={`${AYLAR[month]} ${year} – menü toplam maliyeti`} value={formatTL(summary.totalCost)} />
        <Stat label="Toplam porsiyon (tahmini üretim)" value={formatNum(summary.totalPortions, 0)} />
        <Stat label="Ortalama porsiyon maliyeti" value={formatTL(summary.avgPortionCost)} hint="toplam maliyet ÷ toplam porsiyon" />
        <Stat
          label="Uyarılar"
          value={<span className={warnings.noRecipe || warnings.missingPrice.size ? "text-amber-700" : "text-brand-700"}>{warnings.noRecipe + warnings.missingPrice.size}</span>}
          hint={
            <>
              {warnings.noRecipe} reçetesiz ürün · {warnings.missingPrice.size} fiyatsız malzeme
            </>
          }
        />
      </div>

      <PlanGrid
        menuId={menu.id}
        slots={menu.slots.map((s) => ({ id: s.id, label: s.label }))}
        days={days}
        optionsBySlot={optionsBySlot}
        names={names}
      />

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Çeşit</th>
                <th className="text-right">Toplam maliyet</th>
                <th className="text-right">Porsiyon</th>
                <th className="text-right">Ort. porsiyon maliyeti</th>
              </tr>
            </thead>
            <tbody>
              {bySlot.map((s) => (
                <tr key={s.slotId}>
                  <td>{s.label}</td>
                  <td className="text-right tabular-nums">{formatTL(s.totalCost)}</td>
                  <td className="text-right tabular-nums">{formatNum(s.servings, 0)}</td>
                  <td className="text-right tabular-nums">{formatTL(s.avg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {warnings.missingPrice.size > 0 && (
          <div className="card text-sm">
            <h3 className="mb-1 font-semibold text-amber-800">Fiyatı bulunmayan malzemeler</h3>
            <p className="mb-2 text-xs text-stone-600">Bu malzemeler maliyete katılmadı. ERP kodlarını girip fiyat aktarımı yapın.</p>
            <p className="text-xs">{[...warnings.missingPrice].sort((a, b) => a.localeCompare(b, "tr")).join(", ")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
