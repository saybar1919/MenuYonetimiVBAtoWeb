import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { CategoryForm, NameForm, StandardCategoriesButton } from "./forms";

export const metadata = { title: "Tanımlar – Menü Yönetimi" };

export default async function TanimlarPage() {
  const [categories, tags] = await Promise.all([
    db.category.findMany({
      orderBy: { sort: "asc" },
      include: { types: { orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } }, _count: { select: { products: true } } },
    }),
    db.contentTag.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } }),
  ]);
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Tanımlar"
        subtitle={
          <>
            Yemek eklerken seçilen <b>kategori</b>, <b>tür</b> (rotasyon için) ve <b>içerik etiketleri</b> burada tanımlanır. Excel&apos;den aktarım
            yaparsanız bunlar dosyadan otomatik gelir.
          </>
        }
        actions={
          <Link href="/urunler/yeni" className="btn">
            Yeni yemek ekle
          </Link>
        }
      />

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Kategoriler ve türler</h2>
          <StandardCategoriesButton />
        </div>
        <p className="text-xs text-stone-500">
          Standart kategoriler: Ana yemek, Yardımcı yemek, Çorba, Tatlı, 5. çeşit, Kahvaltı, Kumanya, Pastane. Tür, aynı kategoride birbirinin yerine
          geçen yemekleri gruplar (örn. ANA YEMEK altında TAVUK, KIRMIZI ET, BAKLİYAT).
        </p>
        {categories.length === 0 && <p className="text-sm text-amber-700">Henüz kategori yok. Yukarıdaki düğmeyle standart kategorileri ekleyebilir ya da aşağıdan kendiniz ekleyebilirsiniz.</p>}
        <div className="divide-y divide-stone-200">
          {categories.map((c) => (
            <div key={c.id} className="grid grid-cols-1 gap-3 py-3 md:grid-cols-2">
              <div>
                <CategoryForm initial={{ id: c.id, name: c.name, group: c.group, sort: c.sort }} />
                <p className="mt-1 text-xs text-stone-500">{c._count.products} yemek</p>
              </div>
              <div className="space-y-1">
                <span className="label">Türler</span>
                {c.types.map((t) => (
                  <div key={t.id} className="flex items-center gap-2">
                    <NameForm kind="type" initial={{ id: t.id, name: t.name }} categoryId={c.id} />
                    <span className="text-xs text-stone-500">{t._count.products} yemek</span>
                  </div>
                ))}
                <NameForm kind="type" categoryId={c.id} placeholder="Yeni tür, örn. TAVUK" />
              </div>
            </div>
          ))}
        </div>
        <div className="border-t border-stone-200 pt-3">
          <h3 className="mb-2 text-sm font-medium">Yeni kategori</h3>
          <CategoryForm />
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">İçerik etiketleri</h2>
        <p className="text-xs text-stone-500">Yemeğin içeriğini belirten etiketler (örn. GLUTEN, SÜT, KIZARTMA). Yemek formunda kutucuk olarak çıkar.</p>
        {tags.map((t) => (
          <div key={t.id} className="flex items-center gap-2">
            <NameForm kind="tag" initial={{ id: t.id, name: t.name }} />
            <span className="text-xs text-stone-500">{t._count.products} yemek</span>
          </div>
        ))}
        <NameForm kind="tag" placeholder="Yeni etiket" />
      </section>
    </div>
  );
}
