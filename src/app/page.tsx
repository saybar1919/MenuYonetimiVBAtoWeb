import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader, Stat } from "@/components/ui";
import { formatDateTR } from "@/lib/text";

export default async function Home() {
  const [products, materials, recipes, libraries, menus, noErp, noPrice, noRecipe, lastImport] = await Promise.all([
    db.product.count({ where: { active: true } }),
    db.material.count({ where: { active: true } }),
    db.recipe.count(),
    db.recipeLibrary.count(),
    db.menu.count({ where: { active: true } }),
    db.material.count({ where: { active: true, erpCode: null, recipeLines: { some: {} } } }),
    db.material.count({ where: { active: true, prices: { none: {} }, recipeLines: { some: {} } } }),
    db.product.count({ where: { active: true, recipes: { none: { lines: { some: {} } } } } }),
    db.priceImport.findFirst({ orderBy: { createdAt: "desc" } }),
  ]);

  const empty = products === 0 && materials === 0;

  return (
    <div className="max-w-5xl">
      <PageHeader title="Ana sayfa" subtitle="Menü planlama, reçete ve maliyet yönetimi" />

      {empty && (
        <div className="card mb-6 border-brand-600 bg-brand-50">
          <h2 className="font-semibold">Başlarken</h2>
          <p className="mt-1 text-sm">
            Veritabanı henüz boş. Mevcut <b>MENÜ HAZIRLAMA</b> Excel dosyanızı yükleyerek malzemeleri, ürünleri, reçeteleri, menüleri ve kayıtlı
            planları tek seferde aktarabilirsiniz.
          </p>
          <Link href="/ayarlar/excel" className="btn btn-primary mt-3">
            Excel&apos;den aktar
          </Link>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Menü" value={menus} />
        <Stat label="Ürün" value={products} />
        <Stat label="Reçete" value={recipes} hint={`${libraries} kütüphane`} />
        <Stat label="Malzeme" value={materials} />
        <Stat label="Son fiyat aktarımı" value={lastImport ? formatDateTR(lastImport.createdAt) : "–"} />
      </div>

      <h2 className="mt-8 mb-2 font-semibold">Dikkat gerektirenler</h2>
      <div className="card divide-y divide-stone-100 p-0">
        <Warn href="/malzemeler?filtre=erpsiz" count={noErp} text="reçetede kullanılan malzemenin ERP (Logo stok) kodu girilmemiş" />
        <Warn href="/malzemeler?filtre=fiyatsiz" count={noPrice} text="reçetede kullanılan malzemenin hiç fiyatı yok (maliyete katılmıyor)" />
        <Warn href="/urunler?filtre=recetesiz" count={noRecipe} text="ürünün malzemeli reçetesi yok" />
      </div>
    </div>
  );
}

function Warn({ href, count, text }: { href: string; count: number; text: string }) {
  return (
    <Link href={href} className="flex items-center justify-between px-4 py-3 text-sm hover:bg-stone-50">
      <span>
        <b className={count > 0 ? "text-amber-700" : "text-stone-500"}>{count}</b> {text}
      </span>
      <span className="text-stone-400">→</span>
    </Link>
  );
}
