import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { currentPrices, librariesTree } from "@/lib/catalog";
import { formatNum, formatTL } from "@/lib/text";
import { LibraryForm } from "../forms";

export default async function KutuphanePage({ params }: PageProps<"/kutuphaneler/[id]">) {
  const id = Number((await params).id);
  const lib = await db.recipeLibrary.findUnique({
    where: { id },
    include: {
      parent: true,
      menus: { orderBy: { sort: "asc" } },
      recipes: { include: { product: { include: { category: true } }, lines: true }, orderBy: { product: { name: "asc" } } },
    },
  });
  if (!lib) notFound();
  const [tree, prices] = await Promise.all([librariesTree(), currentPrices()]);
  const cost = (lines: { materialId: number; quantity: unknown }[]) =>
    lines.reduce((s, l) => s + Number(l.quantity) * (prices.get(l.materialId)?.price ?? 0), 0);

  return (
    <div className="max-w-5xl">
      <PageHeader
        title={lib.name}
        back={{ href: "/kutuphaneler", label: "Kütüphaneler" }}
        subtitle={
          lib.parent ? (
            <>
              Bu kütüphanede olmayan reçeteler <b>{lib.parent.name}</b> kütüphanesinden alınır.
            </>
          ) : (
            "Bağımsız (en üst) kütüphane."
          )
        }
      />
      <div className="card mb-6">
        <LibraryForm libraries={tree} initial={{ id: lib.id, name: lib.name, parentId: lib.parentId, note: lib.note }} />
        {lib.menus.length > 0 && (
          <p className="mt-3 text-xs text-stone-600">Bu kütüphaneyi kullanan menüler: {lib.menus.map((m) => m.name).join(", ")}</p>
        )}
      </div>
      <h2 className="mb-2 font-semibold">Bu kütüphanedeki reçeteler ({lib.recipes.length})</h2>
      {lib.parent && (
        <p className="mb-2 text-sm text-stone-600">
          Kuruma özel reçete eklemek için ürünün sayfasında bu kütüphanenin satırındaki &quot;Farklı reçete oluştur&quot; düğmesini kullanın.
        </p>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Ürün</th>
              <th>Kategori</th>
              <th className="text-right">Porsiyon</th>
              <th className="text-right">Malzeme</th>
              <th className="text-right">Porsiyon maliyeti (bugün)</th>
            </tr>
          </thead>
          <tbody>
            {lib.recipes.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/receteler/${r.id}`} className="link">
                    {r.product.name}
                  </Link>
                </td>
                <td className="text-stone-600">{r.product.category.name}</td>
                <td className="text-right tabular-nums">{r.portionGram ? `${formatNum(Number(r.portionGram), 0)} g` : ""}</td>
                <td className="text-right tabular-nums">{r.lines.length || <span className="badge badge-warn">yok</span>}</td>
                <td className="text-right tabular-nums">{r.lines.length ? formatTL(cost(r.lines)) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
