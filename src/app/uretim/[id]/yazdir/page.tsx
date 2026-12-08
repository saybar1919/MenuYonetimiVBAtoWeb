import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDateTR, formatNum, GUNLER } from "@/lib/text";
import { PrintButton } from "./print-button";

export default async function YazdirPage({ params }: PageProps<"/uretim/[id]/yazdir">) {
  const id = Number((await params).id);
  const order = await db.productionOrder.findUnique({
    where: { id },
    include: {
      warehouse: true,
      items: { include: { menu: true, product: true }, orderBy: [{ menu: { sort: "asc" } }, { sort: "asc" }] },
      materials: { include: { material: true } },
    },
  });
  if (!order) notFound();
  const menus = new Map<string, typeof order.items>();
  for (const it of order.items.filter((i) => i.portions > 0)) menus.set(it.menu.name, [...(menus.get(it.menu.name) ?? []), it]);
  const mats = [...order.materials].sort(
    (a, b) => (a.material.category ?? "").localeCompare(b.material.category ?? "", "tr") || a.material.name.localeCompare(b.material.name, "tr"),
  );
  const title = `Üretim emri #${order.id} · ${formatDateTR(order.date)} ${GUNLER[order.date.getUTCDay()]}`;

  return (
    <div className="mx-auto max-w-4xl bg-white p-6 text-sm print:p-0">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <span className="text-stone-500">Yazdırma önizlemesi</span>
        <PrintButton />
      </div>

      <h1 className="text-xl font-bold">{title}</h1>
      <h2 className="mt-1 mb-3 text-base font-semibold">Mutfak üretim listesi</h2>
      {[...menus.entries()].map(([name, items]) => (
        <div key={name} className="mb-3 break-inside-avoid">
          <div className="font-semibold">{name}</div>
          <table className="table">
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="w-40 text-stone-600">{i.slotLabel}</td>
                  <td>{i.product.name}</td>
                  <td className="w-28 text-right font-semibold tabular-nums">{formatNum(i.portions, 0)} porsiyon</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      <div className="break-before-page pt-4">
        <h1 className="text-xl font-bold">{title}</h1>
        <h2 className="mt-1 mb-3 text-base font-semibold">Depo çekme listesi{order.warehouse ? ` – ${order.warehouse.name}` : ""}</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Kategori</th>
              <th>Malzeme</th>
              <th className="text-right">İstenen</th>
              <th>Birim</th>
              <th className="text-right">Alış biriminde</th>
              <th className="w-32 text-right">Teslim edilen</th>
            </tr>
          </thead>
          <tbody>
            {mats
              .filter((m) => Number(m.plannedQty) > 0)
              .map((m) => {
                const f = Number(m.material.purchaseFactor) || 1;
                return (
                  <tr key={m.id}>
                    <td className="text-stone-600">{m.material.category}</td>
                    <td>
                      {m.material.erpCode && <span className="mr-1 font-mono text-xs text-stone-500">{m.material.erpCode}</span>}
                      {m.material.name}
                    </td>
                    <td className="text-right font-semibold tabular-nums">{formatNum(Number(m.plannedQty), 3)}</td>
                    <td>{m.material.unit}</td>
                    <td className="text-right tabular-nums text-stone-600">
                      {m.material.purchaseUnit && f !== 1 ? `${formatNum(Number(m.plannedQty) / f, 2)} ${m.material.purchaseUnit}` : ""}
                    </td>
                    <td className="border-b border-stone-400"></td>
                  </tr>
                );
              })}
          </tbody>
        </table>
        <div className="mt-10 grid grid-cols-2 gap-10 text-center text-xs">
          <div className="border-t border-stone-400 pt-1">Teslim eden (depo)</div>
          <div className="border-t border-stone-400 pt-1">Teslim alan (mutfak)</div>
        </div>
      </div>
    </div>
  );
}
