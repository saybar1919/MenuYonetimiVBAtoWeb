import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { formatDateTR, formatNum, formatTL } from "@/lib/text";
import { MaterialForm } from "../forms";
import { deleteMaterialPrice } from "@/app/actions/materials";

export default async function MalzemePage({ params }: PageProps<"/malzemeler/[id]">) {
  const id = Number((await params).id);
  const m = await db.material.findUnique({
    where: { id },
    include: {
      prices: { orderBy: { date: "desc" }, take: 100, include: { import: true } },
      recipeLines: { include: { recipe: { include: { product: true, library: true } } } },
    },
  });
  if (!m) notFound();
  const cats = await db.material.findMany({ distinct: ["category"], select: { category: true }, where: { category: { not: null } } });

  return (
    <div className="max-w-5xl">
      <PageHeader title={m.name} back={{ href: "/malzemeler", label: "Malzemeler" }} />
      <div className="card mb-6">
        <MaterialForm
          categories={cats.map((c) => c.category!)}
          initial={{
            id: m.id,
            name: m.name,
            category: m.category,
            unit: m.unit,
            erpCode: m.erpCode,
            purchaseUnit: m.purchaseUnit,
            purchaseFactor: Number(m.purchaseFactor),
            active: m.active,
          }}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-2 font-semibold">Fiyat geçmişi</h2>
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th className="text-right">Birim fiyat ({m.unit})</th>
                  <th>Dosyadaki fiyat</th>
                  <th>Kaynak</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {m.prices.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-stone-500">
                      Henüz fiyat yok.
                    </td>
                  </tr>
                )}
                {m.prices.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDateTR(p.date)}</td>
                    <td className="text-right tabular-nums">{formatTL(Number(p.unitPrice), 4)}</td>
                    <td className="text-stone-600">
                      {p.rawPrice !== null ? `${formatNum(Number(p.rawPrice), 4)} / ${p.rawUnit ?? m.unit}` : ""}
                    </td>
                    <td className="text-xs text-stone-600">{p.import ? p.import.fileName : p.source}</td>
                    <td>
                      <form action={deleteMaterialPrice}>
                        <input type="hidden" name="id" value={p.id} />
                        <button className="btn btn-sm btn-danger" title="Bu fiyat kaydını sil">
                          Sil
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <h2 className="mb-2 font-semibold">Kullanıldığı reçeteler ({m.recipeLines.length})</h2>
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead>
                <tr>
                  <th>Ürün</th>
                  <th>Kütüphane</th>
                  <th className="text-right">Porsiyon miktarı</th>
                </tr>
              </thead>
              <tbody>
                {m.recipeLines.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <Link className="link" href={`/receteler/${l.recipeId}`}>
                        {l.recipe.product.name}
                      </Link>
                    </td>
                    <td className="text-stone-600">{l.recipe.library.name}</td>
                    <td className="text-right tabular-nums">
                      {formatNum(Number(l.quantity), 5)} {m.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
