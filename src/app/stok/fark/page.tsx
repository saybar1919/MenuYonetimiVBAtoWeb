import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { computeStock } from "@/lib/stock";
import { loadPriceBook, priceAt } from "@/lib/cost";
import { formatDateTR, isoDay, parseDate } from "@/lib/text";
import { AdjustmentTable } from "./client";

export const metadata = { title: "Sayım farkı – Menü Yönetimi" };

export default async function SayimFarkiPage({ searchParams }: PageProps<"/stok/fark">) {
  const sp = await searchParams;
  const warehouses = await db.warehouse.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  if (warehouses.length === 0) {
    return (
      <div>
        <PageHeader title="Sayım farkı" />
        <p className="text-sm">
          Önce bir depo tanımlayın:{" "}
          <Link className="link" href="/stok">
            Depo ilk mevcut
          </Link>
        </p>
      </div>
    );
  }
  const warehouse = warehouses.find((w) => w.id === Number(sp.depo)) ?? warehouses[0];
  const date = parseDate(String(sp.tarih ?? "")) ?? parseDate(new Date())!;
  const day = isoDay(date);
  const [materials, stock, history] = await Promise.all([
    db.material.findMany({ where: { active: true }, orderBy: [{ category: "asc" }, { name: "asc" }] }),
    computeStock(warehouse.id, date),
    db.stockAdjustment.findMany({
      where: { warehouseId: warehouse.id },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: 15,
      include: { _count: { select: { lines: true } } },
    }),
  ]);
  const book = await loadPriceBook(materials.map((m) => m.id), date);
  const stockOf = new Map(stock.map((s) => [s.materialId, s.current]));

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Sayım farkı"
        subtitle="Depodaki fiili sayımla sistemdeki miktar arasındaki farkı düzeltir. Kaydedince Artacak sütunundaki miktarlar stoğa eklenir, Azalacak sütunundakiler stoktan düşülür. Miktarlar malzemenin reçete biriminde girilir."
      />
      <form className="card mb-4 flex flex-wrap items-end gap-2">
        <label>
          <span className="label">Depo</span>
          <select name="depo" defaultValue={warehouse.id} className="input w-48">
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Fark tarihi</span>
          <input type="date" name="tarih" defaultValue={day} className="input" />
        </label>
        <button className="btn">Göster</button>
        <span className="pb-2 text-xs text-stone-500">&quot;Miktar (sistem)&quot; bu tarihin sonundaki stoktur.</span>
      </form>

      {history.length > 0 && (
        <div className="card mb-4">
          <h2 className="mb-2 text-sm font-medium">Kayıtlı sayım farkları</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {history.map((h) => (
              <li key={h.id}>
                <Link className="link" href={`/stok/fark/${h.id}`}>
                  #{h.id} · {formatDateTR(h.date)} · {h._count.lines} kalem{h.note ? ` · ${h.note}` : ""}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AdjustmentTable
        key={`${warehouse.id}-${day}`}
        warehouseId={warehouse.id}
        date={day}
        rows={materials.map((m) => ({
          id: m.id,
          name: m.name,
          category: m.category,
          unit: m.unit,
          erpCode: m.erpCode,
          stock: stockOf.get(m.id) ?? 0,
          price: priceAt(book, m.id, date),
        }))}
      />
    </div>
  );
}
