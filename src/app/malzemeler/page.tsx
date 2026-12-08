import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader, Empty } from "@/components/ui";
import { formatDateTR, formatTL } from "@/lib/text";
import { ErpCodeCell, MaterialCardsUpload, MaterialForm } from "./forms";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Malzemeler – Menü Yönetimi" };

export default async function MalzemelerPage({ searchParams }: PageProps<"/malzemeler">) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim();
  const filtre = String(sp.filtre ?? "");
  const where: Prisma.MaterialWhereInput = {};
  if (q) where.OR = [{ name: { contains: q, mode: "insensitive" } }, { erpCode: { contains: q, mode: "insensitive" } }];
  if (filtre === "kodsuz" || filtre === "erpsiz") Object.assign(where, { erpCode: null });
  if (filtre === "fiyatsiz") Object.assign(where, { prices: { none: {} }, recipeLines: { some: {} } });
  if (filtre === "pasif") where.active = false;
  else where.active = true;

  const [materials, cats, codeless] = await Promise.all([
    db.material.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        prices: { orderBy: { date: "desc" }, take: 1 },
        _count: { select: { recipeLines: true } },
      },
    }),
    db.material.findMany({ distinct: ["category"], select: { category: true }, where: { category: { not: null } } }),
    db.material.count({ where: { erpCode: null, active: true } }),
  ]);
  const yeni = sp.yeni === "1";
  const categories = cats.map((c) => c.category!).sort((a, b) => a.localeCompare(b, "tr"));

  return (
    <div>
      <PageHeader
        title="Malzemeler"
        subtitle="Malzeme kartları: kod, ad ve birim. Tüm aktarım, rapor ve reçete bağlantıları malzeme koduna göre yürür; kod zorunlu ve tekildir."
        actions={
          // eslint-disable-next-line @next/next/no-html-link-for-pages -- dosya indirme
          <a href="/malzemeler/excel" className="btn">
            Kart listesini Excel&apos;e aktar
          </a>
        }
      />

      {codeless > 0 && (
        <p className="card mb-4 border-amber-300 bg-amber-50 text-sm text-amber-900">
          <b>{codeless}</b> aktif kartın malzeme kodu yok; bu kartlar dosya aktarımlarında eşleşmez.{" "}
          <Link className="link" href="/malzemeler?filtre=kodsuz">
            Kodsuz kartları göster
          </Link>{" "}
          ya da kart listesini Excel&apos;e aktarıp kodları doldurun ve geri yükleyin.
        </p>
      )}

      <details className="card mb-4" open={yeni}>
        <summary className="cursor-pointer text-sm font-medium">+ Yeni malzeme kartı</summary>
        <div className="mt-3">
          <MaterialForm
            categories={categories}
            initial={
              yeni
                ? { name: String(sp.ad ?? ""), category: null, unit: "KİLOGRAM", erpCode: String(sp.kod ?? ""), purchaseUnit: null, purchaseFactor: 1, active: true }
                : undefined
            }
          />
        </div>
      </details>

      <details className="card mb-4">
        <summary className="cursor-pointer text-sm font-medium">Kart listesini Excel&apos;den al (toplu kod / ad / birim düzeltme)</summary>
        <div className="mt-3 space-y-2">
          <p className="text-xs text-stone-600">
            1) Yukarıdaki &quot;Kart listesini Excel&apos;e aktar&quot; ile listeyi indirin. 2) Malzeme Kodu sütununu (örn. düşey ara ile Logo&apos;dan) doldurun,
            gerekirse ad ve birimleri düzeltin, yeni kartları Sistem No boş olarak alta ekleyin. 3) Dosyayı buradan yükleyin. Satırlar Sistem No ile
            eşleşir; kartların bağlı olduğu reçeteler, stoklar ve fiyatlar korunur.
          </p>
          <MaterialCardsUpload />
        </div>
      </details>

      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={q} placeholder="Kod veya ad ara…" className="input w-64" />
        <select name="filtre" defaultValue={filtre} className="input w-auto">
          <option value="">Tüm aktif malzemeler</option>
          <option value="kodsuz">Malzeme kodu eksik</option>
          <option value="fiyatsiz">Fiyatı olmayan (reçetede kullanılan)</option>
          <option value="pasif">Pasif malzemeler</option>
        </select>
        <button className="btn">Listele</button>
        <span className="text-sm text-stone-500">{materials.length} malzeme</span>
      </form>

      {materials.length === 0 ? (
        <Empty>Kayıt bulunamadı.</Empty>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Malzeme kodu</th>
                <th>Malzeme adı</th>
                <th>Kategori</th>
                <th>Birim</th>
                <th className="text-right">Son fiyat (reçete birimi)</th>
                <th>Fiyat tarihi</th>
                <th className="text-right">Reçete satırı</th>
              </tr>
            </thead>
            <tbody>
              {materials.map((m) => {
                const p = m.prices[0];
                return (
                  <tr key={m.id} className="hover:bg-stone-50">
                    <td>
                      <ErpCodeCell id={m.id} value={m.erpCode} />
                    </td>
                    <td>
                      <Link href={`/malzemeler/${m.id}`} className="link font-medium">
                        {m.name}
                      </Link>
                    </td>
                    <td className="text-stone-600">{m.category}</td>
                    <td className="text-stone-600">
                      {m.unit}
                      {m.purchaseUnit && <span className="text-xs text-stone-400"> (alış: {m.purchaseUnit})</span>}
                    </td>
                    <td className="text-right tabular-nums">{p ? formatTL(Number(p.unitPrice), 4) : <span className="badge badge-warn">fiyat yok</span>}</td>
                    <td className="text-stone-600">{p ? formatDateTR(p.date) : ""}</td>
                    <td className="text-right tabular-nums text-stone-600">{m._count.recipeLines}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
