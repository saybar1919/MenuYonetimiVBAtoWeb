import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { categoriesWithTypes, currentPrices, librariesTree } from "@/lib/catalog";
import { formatNum, formatTL } from "@/lib/text";
import { EditProductForm } from "../product-form";
import { createEmptyRecipe, overrideRecipeInLibrary } from "@/app/actions/catalog";

export default async function UrunPage({ params }: PageProps<"/urunler/[id]">) {
  const id = Number((await params).id);
  const product = await db.product.findUnique({
    where: { id },
    include: {
      contentTags: true,
      recipes: { include: { library: true, lines: true, sourceRecipe: { include: { product: true, library: true } } } },
      _count: { select: { menuItems: true } },
    },
  });
  if (!product) notFound();
  // Aylara göre menüde kullanım sayısı (Excel'deki ay sütunlarının karşılığı)
  const usage = await db.$queryRaw<{ ay: string; menu: string; adet: number }[]>`
    SELECT to_char(d."date", 'YYYY-MM') AS ay, m."name" AS menu, COUNT(*)::int AS adet
    FROM "MenuDayItem" i
    JOIN "MenuDay" d ON d."id" = i."menuDayId"
    JOIN "Menu" m ON m."id" = d."menuId"
    WHERE i."productId" = ${id}
    GROUP BY 1, 2 ORDER BY 1 DESC, 2`;
  const months = [...new Set(usage.map((u) => u.ay))];
  const usageMenus = [...new Set(usage.map((u) => u.menu))].sort();
  const usageOf = (ay: string, menu: string) => usage.find((u) => u.ay === ay && u.menu === menu)?.adet ?? 0;
  const [categories, tags, libraries, prices] = await Promise.all([
    categoriesWithTypes(),
    db.contentTag.findMany({ orderBy: { name: "asc" } }),
    librariesTree(),
    currentPrices(),
  ]);

  const byLib = new Map(product.recipes.map((r) => [r.libraryId, r]));
  // Her kitapta geçerli reçete: kendi reçetesi ya da üst kitaptan gelen
  const effective = libraries.map((l) => {
    let cur: number | null = l.id;
    while (cur) {
      const r = byLib.get(cur);
      if (r) return { lib: l, recipe: r, inherited: cur !== l.id };
      cur = libraries.find((x) => x.id === cur)?.parentId ?? null;
    }
    return { lib: l, recipe: null, inherited: false };
  });

  const cost = (lines: { materialId: number; quantity: unknown }[]) =>
    lines.reduce((s, l) => s + Number(l.quantity) * (prices.get(l.materialId)?.price ?? 0), 0);

  return (
    <div className="max-w-5xl">
      <PageHeader
        title={product.name}
        back={{ href: "/urunler", label: "Ürünler" }}
        subtitle={`Menülerde ${product._count.menuItems} kez kullanılmış.`}
        actions={
          product.recipes[0] && (
            <Link href={`/urunler/yeni?kaynak=${product.recipes[0].id}`} className="btn">
              Bu yemekten yeni yemek türet
            </Link>
          )
        }
      />
      <div className="card mb-6">
        <EditProductForm
          categories={categories.map((c) => ({ id: c.id, name: c.name, types: c.types.map((t) => ({ id: t.id, name: t.name })) }))}
          tags={tags}
          product={{
            id: product.id,
            name: product.name,
            categoryId: product.categoryId,
            productTypeId: product.productTypeId,
            tagIds: product.contentTags.map((t) => t.id),
            active: product.active,
            note: product.note,
          }}
        />
      </div>

      <h2 className="mb-1 font-semibold">Kitaplara göre reçete</h2>
      <p className="mb-2 text-sm text-stone-600">
        Her reçete kitabı bu yemeğin kendi reçetesini tutar; menü hangi kitapla hazırlandıysa o kitaptaki reçete kullanılır. Kitapta reçete
        yoksa &quot;Reçete oluştur&quot; ile açın ya da başka kitaptaki reçeteyi kopyalayın.
      </p>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Kitap</th>
              <th>Geçerli reçete</th>
              <th className="text-right">Porsiyon</th>
              <th className="text-right" title="100 gramda">Enerji (kcal)</th>
              <th className="text-right" title="100 gramda">Protein</th>
              <th className="text-right" title="100 gramda">Yağ</th>
              <th className="text-right" title="100 gramda">Karbonhidrat</th>
              <th className="text-right">Malzeme</th>
              <th className="text-right">Porsiyon maliyeti (bugün)</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {effective.map(({ lib, recipe, inherited }) => (
              <tr key={lib.id}>
                <td style={{ paddingLeft: 8 + lib.depth * 16 }}>{lib.name}</td>
                <td>
                  {!recipe ? (
                    <span className="badge badge-err">reçete yok</span>
                  ) : inherited ? (
                    <span className="text-stone-500">↑ {recipe.library.name} kitabından</span>
                  ) : (
                    <Link href={`/receteler/${recipe.id}`} className="link font-medium">
                      Kendi reçetesi
                    </Link>
                  )}
                  {recipe && !inherited && recipe.sourceRecipe && (
                    <div className="text-xs text-stone-500">
                      Kopyalandığı: {recipe.sourceRecipe.product.name} ({recipe.sourceRecipe.library.name})
                    </div>
                  )}
                </td>
                <td className="text-right tabular-nums">{recipe?.portionGram ? `${formatNum(Number(recipe.portionGram), 0)} g` : ""}</td>
                {(["energy", "protein", "fat", "carb"] as const).map((k) => (
                  <td key={k} className="text-right tabular-nums">
                    {recipe?.[k] != null ? formatNum(Number(recipe[k]), 1) : ""}
                  </td>
                ))}
                <td className="text-right tabular-nums">{recipe?.lines.length ?? ""}</td>
                <td className="text-right tabular-nums">{recipe && recipe.lines.length ? formatTL(cost(recipe.lines)) : ""}</td>
                <td className="text-right">
                  {recipe && !inherited ? (
                    <Link href={`/receteler/${recipe.id}`} className="btn btn-sm">
                      Düzenle
                    </Link>
                  ) : (
                    <form action={recipe ? overrideRecipeInLibrary : createEmptyRecipe} className="inline">
                      <input type="hidden" name="productId" value={product.id} />
                      <input type="hidden" name="libraryId" value={lib.id} />
                      {recipe && <input type="hidden" name="recipeId" value={recipe.id} />}
                      <button className="btn btn-sm">{recipe ? "Farklı reçete oluştur" : "Reçete oluştur"}</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mb-1 mt-6 font-semibold">Aylara göre menüde kullanım</h2>
      <p className="mb-2 text-sm text-stone-600">Rotasyon kontrolü için: bu yemeğin her ay kaç gün menüye konduğu.</p>
      {months.length === 0 ? (
        <p className="text-sm text-stone-500">Bu yemek henüz hiçbir menüde kullanılmamış.</p>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Ay</th>
                {usageMenus.map((m) => (
                  <th key={m} className="text-right">
                    {m}
                  </th>
                ))}
                <th className="text-right">Toplam</th>
              </tr>
            </thead>
            <tbody>
              {months.map((ay) => (
                <tr key={ay}>
                  <td className="tabular-nums">{ay}</td>
                  {usageMenus.map((m) => (
                    <td key={m} className="text-right tabular-nums">
                      {usageOf(ay, m) || ""}
                    </td>
                  ))}
                  <td className="text-right font-medium tabular-nums">{usage.filter((u) => u.ay === ay).reduce((a, u) => a + u.adet, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
