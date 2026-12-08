import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { currentPrices, librariesTree } from "@/lib/catalog";
import { formatDateTR } from "@/lib/text";
import { num } from "@/lib/cost";
import { RecipeEditor } from "./editor";
import { CopyToLibraryForm } from "./copy-form";
import { deleteRecipe } from "@/app/actions/catalog";

export default async function RecetePage({ params }: PageProps<"/receteler/[id]">) {
  const id = Number((await params).id);
  const recipe = await db.recipe.findUnique({
    where: { id },
    include: {
      product: { include: { category: true, recipes: { select: { libraryId: true } } } },
      library: true,
      lines: { orderBy: { sort: "asc" } },
      sourceRecipe: { include: { product: true, library: true } },
      copies: { include: { product: true, library: true } },
    },
  });
  if (!recipe) notFound();
  const [materials, prices, libraries] = await Promise.all([
    db.material.findMany({ where: { OR: [{ active: true }, { recipeLines: { some: { recipeId: id } } }] }, orderBy: { name: "asc" } }),
    currentPrices(),
    librariesTree(),
  ]);
  const hasRecipe = new Set(recipe.product.recipes.map((r) => r.libraryId));

  return (
    <div className="max-w-5xl">
      <PageHeader
        back={{ href: `/urunler/${recipe.productId}`, label: recipe.product.name }}
        title={
          <>
            {recipe.product.name} <span className="text-base font-normal text-stone-500">· {recipe.library.name} reçetesi</span>
          </>
        }
        subtitle={
          <>
            {recipe.product.category.name}
            {recipe.sourceRecipe && (
              <>
                {" · "}Kopyalandığı reçete:{" "}
                <Link className="link" href={`/receteler/${recipe.sourceRecipe.id}`}>
                  {recipe.sourceRecipe.product.name} ({recipe.sourceRecipe.library.name})
                </Link>
              </>
            )}
            {" · "}Son değişiklik: {formatDateTR(recipe.updatedAt)}
          </>
        }
      />

      <RecipeEditor
        recipe={{
          id: recipe.id,
          portionGram: num(recipe.portionGram),
          energy: num(recipe.energy),
          protein: num(recipe.protein),
          fat: num(recipe.fat),
          carb: num(recipe.carb),
          note: recipe.note,
          lines: recipe.lines.map((l) => ({ materialId: l.materialId, quantity: Number(l.quantity) })),
        }}
        materials={materials.map((m) => {
          const p = prices.get(m.id);
          return { id: m.id, name: m.name, unit: m.unit, price: p?.price ?? null, priceDate: p ? formatDateTR(p.date) : null };
        })}
      />

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="card">
          <h3 className="mb-1 font-semibold">Başka kitaba kopyala</h3>
          <p className="mb-3 text-xs text-stone-600">Bir kuruma özel farklı reçete oluşturmak için. Kopya bağımsızdır; bu reçete değişmez.</p>
          <CopyToLibraryForm recipeId={recipe.id} libraries={libraries.filter((l) => !hasRecipe.has(l.id))} />
        </div>
        <div className="card">
          <h3 className="mb-1 font-semibold">Bu reçeteden yeni yemek</h3>
          <p className="mb-3 text-xs text-stone-600">Bu reçeteyi kopyalayarak farklı adla yeni bir ürün oluşturur.</p>
          <Link href={`/urunler/yeni?kaynak=${recipe.id}`} className="btn">
            Yeni yemek oluştur
          </Link>
          {recipe.copies.length > 0 && (
            <p className="mt-3 text-xs text-stone-600">
              Bu reçeteden kopyalananlar:{" "}
              {recipe.copies.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link className="link" href={`/receteler/${c.id}`}>
                    {c.product.name} ({c.library.name})
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
      <form action={deleteRecipe} className="mt-6">
        <input type="hidden" name="id" value={recipe.id} />
        <button className="btn btn-sm btn-danger">Bu reçeteyi sil</button>
        <span className="ml-2 text-xs text-stone-500">Silinirse yemek bu kitaptan çıkar; bu kitabı kullanan menülerde reçetesiz görünür.</span>
      </form>
    </div>
  );
}
