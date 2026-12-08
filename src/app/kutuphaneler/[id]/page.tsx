import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { currentPrices, librariesTree } from "@/lib/catalog";
import { formatNum, formatTL } from "@/lib/text";
import { AddProductForm, DeleteLibraryForm, ImportLibraryForm, LibraryForm } from "../forms";

export default async function KutuphanePage({ params }: PageProps<"/kutuphaneler/[id]">) {
  const id = Number((await params).id);
  const lib = await db.recipeLibrary.findUnique({
    where: { id },
    include: {
      parent: true,
      children: { select: { name: true } },
      menus: { orderBy: { sort: "asc" } },
      recipes: { include: { product: { include: { category: true } }, lines: true }, orderBy: { product: { name: "asc" } } },
    },
  });
  if (!lib) notFound();
  const [tree, prices, products] = await Promise.all([
    librariesTree(),
    currentPrices(),
    db.product.findMany({
      where: { active: true, recipes: { none: { libraryId: id } } },
      select: { id: true, name: true, category: { select: { name: true } }, recipes: { select: { id: true, library: { select: { name: true } } } } },
      orderBy: { name: "asc" },
    }),
  ]);
  const cost = (lines: { materialId: number; quantity: unknown }[]) =>
    lines.reduce((s, l) => s + Number(l.quantity) * (prices.get(l.materialId)?.price ?? 0), 0);

  return (
    <div className="max-w-5xl">
      <PageHeader
        title={lib.name}
        back={{ href: "/kutuphaneler", label: "Kitaplar" }}
        subtitle={
          lib.parent ? (
            <>
              Bu kitapta reçetesi olmayan yemekler <b>{lib.parent.name}</b> kitabından alınır.
            </>
          ) : (
            "Bu kitabı kullanan menülerde yalnız bu kitaptaki reçeteler kullanılır."
          )
        }
      />
      <div className="card mb-6">
        <LibraryForm libraries={tree} initial={{ id: lib.id, name: lib.name, parentId: lib.parentId, note: lib.note }} />
        {lib.menus.length > 0 && (
          <p className="mt-3 text-xs text-stone-600">Bu kitabı kullanan menüler: {lib.menus.map((m) => m.name).join(", ")}</p>
        )}
      </div>
      <details className="card mb-4" open={lib.recipes.length === 0}>
        <summary className="cursor-pointer text-sm font-medium">+ Bu kitaba yemek ekle</summary>
        <div className="mt-3 space-y-4">
          <AddProductForm
            libraryId={lib.id}
            products={products.map((p) => ({
              id: p.id,
              name: p.name,
              category: p.category.name,
              recipes: p.recipes.map((r) => ({ id: r.id, library: r.library.name })),
            }))}
          />
          <p className="text-xs text-stone-600">
            Listede olmayan yeni bir yemek mi?{" "}
            <Link className="link" href={`/urunler/yeni?kitap=${lib.id}`}>
              Yeni yemek oluştur
            </Link>{" "}
            (reçetesi bu kitaba kaydedilir).
          </p>
          {tree.length > 1 && (
            <div className="border-t border-stone-200 pt-3">
              <p className="mb-2 text-xs text-stone-600">Ya da başka bir kitabın, bu kitapta olmayan tüm reçetelerini tek seferde kopyalayın:</p>
              <ImportLibraryForm libraryId={lib.id} libraries={tree.filter((l) => l.id !== lib.id).map((l) => ({ id: l.id, name: l.name }))} />
            </div>
          )}
        </div>
      </details>
      <h2 className="mb-2 font-semibold">Bu kitaptaki yemekler ve reçeteler ({lib.recipes.length})</h2>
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
      <details className="card mt-6">
        <summary className="cursor-pointer text-sm font-medium text-red-700">Kitabı sil</summary>
        <div className="mt-3">
          <DeleteLibraryForm
            id={lib.id}
            recipeCount={lib.recipes.length}
            blocked={
              lib.menus.length
                ? `şu menüler bu kitabı kullanıyor: ${lib.menus.map((m) => m.name).join(", ")}. Önce menülerin reçete kitabını değiştirin.`
                : lib.children.length
                  ? `şu kitaplar bu kitaba üst kitap olarak bağlı: ${lib.children.map((c) => c.name).join(", ")}.`
                  : null
            }
          />
        </div>
      </details>
    </div>
  );
}
