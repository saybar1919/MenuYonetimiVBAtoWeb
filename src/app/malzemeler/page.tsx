import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader, Empty } from "@/components/ui";
import { formatDateTR, formatTL } from "@/lib/text";
import { ErpCodeCell, MaterialForm } from "./forms";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Malzemeler – Menü Yönetimi" };

export default async function MalzemelerPage({ searchParams }: PageProps<"/malzemeler">) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim();
  const filtre = String(sp.filtre ?? "");
  const where: Prisma.MaterialWhereInput = {};
  if (q) where.OR = [{ name: { contains: q, mode: "insensitive" } }, { erpCode: { contains: q, mode: "insensitive" } }];
  if (filtre === "erpsiz") Object.assign(where, { erpCode: null, recipeLines: { some: {} } });
  if (filtre === "fiyatsiz") Object.assign(where, { prices: { none: {} }, recipeLines: { some: {} } });
  if (filtre === "pasif") where.active = false;
  else where.active = true;

  const [materials, cats] = await Promise.all([
    db.material.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        prices: { orderBy: { date: "desc" }, take: 1 },
        _count: { select: { recipeLines: true } },
      },
    }),
    db.material.findMany({ distinct: ["category"], select: { category: true }, where: { category: { not: null } } }),
  ]);
  const categories = cats.map((c) => c.category!).sort((a, b) => a.localeCompare(b, "tr"));

  return (
    <div>
      <PageHeader
        title="Malzemeler"
        subtitle="Malzeme kartları, Logo stok kodları ve son alış fiyatları. Fiyatlar 'Fiyat aktarımı' ekranından dosya ile yüklenir."
      />

      <details className="card mb-4">
        <summary className="cursor-pointer text-sm font-medium">+ Yeni malzeme</summary>
        <div className="mt-3">
          <MaterialForm categories={categories} />
        </div>
      </details>

      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={q} placeholder="Ad veya ERP kodu ara…" className="input w-64" />
        <select name="filtre" defaultValue={filtre} className="input w-auto">
          <option value="">Tüm aktif malzemeler</option>
          <option value="erpsiz">ERP kodu eksik (reçetede kullanılan)</option>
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
                <th>Malzeme</th>
                <th>Kategori</th>
                <th>Birim</th>
                <th>ERP kodu</th>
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
                      <Link href={`/malzemeler/${m.id}`} className="link font-medium">
                        {m.name}
                      </Link>
                    </td>
                    <td className="text-stone-600">{m.category}</td>
                    <td className="text-stone-600">
                      {m.unit}
                      {m.purchaseUnit && <span className="text-xs text-stone-400"> (alış: {m.purchaseUnit})</span>}
                    </td>
                    <td>
                      <ErpCodeCell id={m.id} value={m.erpCode} />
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
