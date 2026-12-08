import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader, Empty } from "@/components/ui";
import { currentPrices } from "@/lib/catalog";
import { formatDateTR, formatNum, formatTL } from "@/lib/text";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Ürünler – Menü Yönetimi" };

export default async function UrunlerPage({ searchParams }: PageProps<"/urunler">) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim();
  const kategori = Number(sp.kategori) || 0;
  const filtre = String(sp.filtre ?? "");

  const where: Prisma.ProductWhereInput = { active: filtre !== "pasif" };
  if (q) where.name = { contains: q, mode: "insensitive" };
  if (kategori) where.categoryId = kategori;
  if (filtre === "recetesiz") where.recipes = { none: { lines: { some: {} } } };

  const [products, categories, prices] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: [{ category: { sort: "asc" } }, { name: "asc" }],
      include: {
        category: true,
        productType: true,
        contentTags: true,
        recipes: { include: { library: true, lines: true }, orderBy: { library: { name: "asc" } } },
      },
    }),
    db.category.findMany({ orderBy: { sort: "asc" } }),
    currentPrices(),
  ]);

  // Menüde kullanım: son kullanım tarihi ve son 3 aydaki gün sayısı
  const usageRows = await db.$queryRaw<{ productId: number; son: Date; adet3: number }[]>`
    SELECT i."productId" AS "productId", MAX(d."date") AS son,
      COUNT(*) FILTER (WHERE d."date" >= (SELECT MAX("date") FROM "MenuDay") - INTERVAL '3 months')::int AS adet3
    FROM "MenuDayItem" i JOIN "MenuDay" d ON d."id" = i."menuDayId"
    GROUP BY 1`;
  const usage = new Map(usageRows.map((u) => [u.productId, u]));

  const costOf = (lines: { materialId: number; quantity: unknown }[]) => {
    let c = 0;
    let missing = 0;
    for (const l of lines) {
      const p = prices.get(l.materialId);
      if (p) c += Number(l.quantity) * p.price;
      else missing++;
    }
    return { c, missing };
  };

  return (
    <div>
      <PageHeader
        title="Ürünler (yemekler)"
        subtitle="Menüde kullanılan ortak yemek adları. Her ürünün reçetesi bir veya daha fazla kitapta tutulur."
        actions={
          <Link href="/urunler/yeni" className="btn btn-primary">
            + Yeni yemek
          </Link>
        }
      />
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={q} placeholder="Ürün ara…" className="input w-64" />
        <select name="kategori" defaultValue={kategori || ""} className="input w-auto">
          <option value="">Tüm kategoriler</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select name="filtre" defaultValue={filtre} className="input w-auto">
          <option value="">Aktif ürünler</option>
          <option value="recetesiz">Malzemeli reçetesi olmayanlar</option>
          <option value="pasif">Pasif ürünler</option>
        </select>
        <button className="btn">Listele</button>
        <span className="text-sm text-stone-500">{products.length} ürün</span>
      </form>
      {products.length === 0 ? (
        <Empty>Kayıt bulunamadı.</Empty>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Ürün</th>
                <th>Kategori</th>
                <th>Tür</th>
                <th>İçerik</th>
                <th className="text-right" title="Menüye konduğu son gün">Son kullanım</th>
                <th className="text-right" title="Planlı son günden geriye 3 ayda kaç gün menüde">Son 3 ay</th>
                <th>Reçeteler · bugünkü porsiyon maliyeti</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-stone-50">
                  <td>
                    <Link href={`/urunler/${p.id}`} className="link font-medium">
                      {p.name}
                    </Link>
                  </td>
                  <td className="text-stone-600">{p.category.name}</td>
                  <td className="text-stone-600">{p.productType?.name}</td>
                  <td className="text-xs text-stone-600">{p.contentTags.map((t) => t.name).join(", ")}</td>
                  <td className="text-right text-xs tabular-nums text-stone-600">{usage.get(p.id) ? formatDateTR(usage.get(p.id)!.son) : ""}</td>
                  <td className="text-right tabular-nums">{usage.get(p.id)?.adet3 || ""}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {p.recipes.length === 0 && <span className="badge badge-err">reçete yok</span>}
                      {p.recipes.map((r) => {
                        const { c, missing } = costOf(r.lines);
                        return (
                          <Link
                            key={r.id}
                            href={`/receteler/${r.id}`}
                            className={`badge ${r.lines.length === 0 ? "badge-warn" : missing ? "badge-warn" : "badge-ok"}`}
                            title={missing ? `${missing} malzemenin fiyatı yok` : undefined}
                          >
                            {r.library.name}: {r.lines.length === 0 ? "malzeme yok" : formatTL(c)}
                            {r.portionGram ? ` · ${formatNum(Number(r.portionGram), 0)} g` : ""}
                          </Link>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
