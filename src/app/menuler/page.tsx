import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { librariesTree } from "@/lib/catalog";
import { formatDateTR } from "@/lib/text";
import { NewMenuForm } from "./forms";

export const metadata = { title: "Menüler – Menü Yönetimi" };

export default async function MenulerPage() {
  const [menus, libraries, categories, last] = await Promise.all([
    db.menu.findMany({ orderBy: [{ active: "desc" }, { sort: "asc" }], include: { library: true, _count: { select: { slots: true, days: true } } } }),
    librariesTree(),
    db.category.findMany({ orderBy: { sort: "asc" } }),
    db.menuDay.groupBy({ by: ["menuId"], _max: { date: true } }),
  ]);
  const lastOf = new Map(last.map((l) => [l.menuId, l._max.date]));
  return (
    <div className="max-w-5xl">
      <PageHeader title="Menüler ve planlama" subtitle="Her kurum/öğün bir menüdür. Planlamaya geçmek için menünün 'Planla' düğmesine basın." />
      <details className="card mb-4">
        <summary className="cursor-pointer text-sm font-medium">+ Yeni menü</summary>
        <div className="mt-3">
          {libraries.length === 0 ? (
            <p className="text-sm text-red-600">Önce bir reçete kütüphanesi oluşturun.</p>
          ) : (
            <NewMenuForm libraries={libraries} categories={categories} />
          )}
        </div>
      </details>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Menü</th>
              <th>Öğün</th>
              <th>Reçete kütüphanesi</th>
              <th className="text-right">Çeşit</th>
              <th className="text-right">Planlı gün</th>
              <th>Son planlı gün</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {menus.map((m) => {
              const lastDay = lastOf.get(m.id);
              const ay = lastDay ? lastDay.toISOString().slice(0, 7) : new Date().toISOString().slice(0, 7);
              return (
                <tr key={m.id} className={m.active ? "" : "opacity-50"}>
                  <td>
                    <Link href={`/menuler/${m.id}`} className="link font-medium">
                      {m.name}
                    </Link>
                  </td>
                  <td className="text-stone-600">{m.meal}</td>
                  <td className="text-stone-600">{m.library.name}</td>
                  <td className="text-right">{m._count.slots}</td>
                  <td className="text-right">{m._count.days}</td>
                  <td className="text-stone-600">{lastDay ? formatDateTR(lastDay) : "–"}</td>
                  <td className="text-right">
                    <Link href={`/menuler/${m.id}/plan?ay=${ay}`} className="btn btn-sm btn-primary">
                      Planla
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
