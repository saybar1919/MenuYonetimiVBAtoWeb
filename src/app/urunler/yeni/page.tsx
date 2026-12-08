import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { categoriesWithTypes, librariesTree } from "@/lib/catalog";
import { NewProductForm } from "../product-form";

export const metadata = { title: "Yeni yemek – Menü Yönetimi" };

export default async function YeniUrunPage({ searchParams }: PageProps<"/urunler/yeni">) {
  const sp = await searchParams;
  const [categories, tags, libraries, recipes] = await Promise.all([
    categoriesWithTypes(),
    db.contentTag.findMany({ orderBy: { name: "asc" } }),
    librariesTree(),
    db.recipe.findMany({
      where: { lines: { some: {} } },
      include: { product: { include: { category: true } }, library: true },
      orderBy: [{ product: { name: "asc" } }],
    }),
  ]);
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Yeni yemek"
        back={{ href: "/urunler", label: "Ürünler" }}
        subtitle="Yeni bir yemeği, var olan herhangi bir reçeteyi kopyalayıp düzenleyerek hızlıca oluşturabilirsiniz."
      />
      {libraries.length === 0 ? (
        <p className="text-sm text-red-600">Önce bir reçete kitabı oluşturun.</p>
      ) : (
        <NewProductForm
          categories={categories.map((c) => ({ id: c.id, name: c.name, types: c.types.map((t) => ({ id: t.id, name: t.name })) }))}
          tags={tags}
          libraries={libraries}
          defaultSourceId={Number(sp.kaynak) || undefined}
          defaultLibraryId={Number(sp.kitap) || undefined}
          recipes={recipes.map((r) => ({ id: r.id, product: r.product.name, library: r.library.name, category: r.product.category.name }))}
        />
      )}
    </div>
  );
}
