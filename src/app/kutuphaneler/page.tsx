import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { librariesTree } from "@/lib/catalog";
import { LibraryForm } from "./forms";

export const metadata = { title: "Reçete kitapları – Menü Yönetimi" };

export default async function KutuphanelerPage() {
  const [tree, counts, menus] = await Promise.all([
    librariesTree(),
    db.recipe.groupBy({ by: ["libraryId"], _count: true }),
    db.menu.findMany({ select: { name: true, libraryId: true }, orderBy: { sort: "asc" } }),
  ]);
  const countOf = new Map(counts.map((c) => [c.libraryId, c._count]));
  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Reçete kitapları"
        subtitle="Her reçete kitabı kendi yemeklerini ve reçetelerini tutar (örn. BP standart, DSİ İhale eki). Menü açılırken hangi kitapla hazırlanacağı seçilir; aynı menü farklı kitapla farklı ihraciye ve maliyet verir."
      />
      <details className="card mb-4">
        <summary className="cursor-pointer text-sm font-medium">+ Yeni kitap</summary>
        <div className="mt-3">
          <LibraryForm libraries={tree.map((l) => ({ ...l, count: countOf.get(l.id) ?? 0 }))} />
        </div>
      </details>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Kitap</th>
              <th className="text-right">Reçete sayısı</th>
              <th>Kullanan menüler</th>
            </tr>
          </thead>
          <tbody>
            {tree.map((l) => (
              <tr key={l.id}>
                <td style={{ paddingLeft: 8 + l.depth * 20 }}>
                  {l.depth > 0 && <span className="text-stone-400">└ </span>}
                  <Link className="link font-medium" href={`/kutuphaneler/${l.id}`}>
                    {l.name}
                  </Link>
                </td>
                <td className="text-right tabular-nums">{countOf.get(l.id) ?? 0}</td>
                <td className="text-xs text-stone-600">
                  {menus
                    .filter((m) => m.libraryId === l.id)
                    .map((m) => m.name)
                    .join(", ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
