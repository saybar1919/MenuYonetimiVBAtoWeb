import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { formatDateTR, formatNum, formatTL, GUNLER, isoDay } from "@/lib/text";
import { STATUS_LABEL, costSummary, peopleCount } from "@/lib/production";
import { NewOrderForm } from "./new-form";

export const metadata = { title: "Üretim emirleri – Menü Yönetimi" };

export default async function UretimPage() {
  const [orders, warehouses] = await Promise.all([
    db.productionOrder.findMany({
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: 60,
      include: { items: { select: { menuId: true, portions: true } }, materials: true, warehouse: true },
    }),
    db.warehouse.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const t = new Date();
  const tomorrow = isoDay(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 1)));

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Üretim emirleri"
        subtitle="Günün menülerinden gerçek üretim sayılarıyla mutfağa üretim emri verin; depo çekme listesi emirle birlikte çıkar, gün sonunda fiili sarf girilerek maliyet kesinleşir."
      />
      <div className="card mb-6">
        <NewOrderForm tomorrow={tomorrow} warehouses={warehouses} />
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>No</th>
              <th>Üretim günü</th>
              <th>Durum</th>
              <th>Depo</th>
              <th className="text-right">Menü</th>
              <th className="text-right">Kişi</th>
              <th className="text-right">Planlanan maliyet</th>
              <th className="text-right">Fiili maliyet</th>
              <th className="text-right">Fiili kişi başı</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 && (
              <tr>
                <td colSpan={9} className="text-center text-stone-500">
                  Henüz üretim emri yok.
                </td>
              </tr>
            )}
            {orders.map((o) => {
              const people = peopleCount(o.items);
              const c = costSummary(o.materials, people);
              return (
                <tr key={o.id} className="hover:bg-stone-50">
                  <td>
                    <Link className="link font-medium" href={`/uretim/${o.id}`}>
                      #{o.id}
                    </Link>
                  </td>
                  <td>
                    {formatDateTR(o.date)} <span className="text-xs text-stone-500">{GUNLER[o.date.getUTCDay()]}</span>
                  </td>
                  <td>
                    <span className={`badge ${o.status === "KAPANDI" ? "badge-ok" : o.status === "ONAYLANDI" ? "badge-warn" : "badge-muted"}`}>
                      {STATUS_LABEL[o.status] ?? o.status}
                    </span>
                  </td>
                  <td className="text-stone-600">{o.warehouse?.name}</td>
                  <td className="text-right">{new Set(o.items.map((i) => i.menuId)).size}</td>
                  <td className="text-right tabular-nums">{formatNum(people, 0)}</td>
                  <td className="text-right tabular-nums">{o.status !== "TASLAK" ? formatTL(c.planned) : "–"}</td>
                  <td className="text-right tabular-nums">{o.status === "KAPANDI" ? formatTL(c.actual) : "–"}</td>
                  <td className="text-right tabular-nums">{o.status === "KAPANDI" ? formatTL(c.actualPerPerson) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
