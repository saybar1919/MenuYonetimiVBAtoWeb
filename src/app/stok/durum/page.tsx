import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader, Stat } from "@/components/ui";
import { computeStock } from "@/lib/stock";
import { loadPriceBook, priceAt } from "@/lib/cost";
import { formatDateTR, formatNum, formatTL, isoDay, parseDate } from "@/lib/text";

export const metadata = { title: "Stok durumu – Menü Yönetimi" };

export default async function StokDurumPage({ searchParams }: PageProps<"/stok/durum">) {
  const sp = await searchParams;
  const warehouses = await db.warehouse.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  if (warehouses.length === 0) {
    return (
      <div>
        <PageHeader title="Stok durumu" />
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
  const asOf = parseDate(String(sp.tarih ?? "")) ?? parseDate(new Date())!;
  const q = String(sp.q ?? "").trim().toLocaleUpperCase("tr-TR");
  const stock = await computeStock(warehouse.id, asOf);
  const ids = stock.map((s) => s.materialId);
  const [materials, book, unassigned] = await Promise.all([
    db.material.findMany({ where: { id: { in: ids } } }),
    loadPriceBook(ids, asOf),
    db.productionOrder.count({ where: { status: "KAPANDI", warehouseId: null } }),
  ]);
  const mat = new Map(materials.map((m) => [m.id, m]));
  const rows = stock
    .map((s) => ({ ...s, m: mat.get(s.materialId)!, price: priceAt(book, s.materialId, asOf) }))
    .filter((r) => r.m && (!q || r.m.name.toLocaleUpperCase("tr-TR").includes(q) || (r.m.erpCode ?? "").toLocaleUpperCase("tr-TR").includes(q)))
    .sort((a, b) => (a.m.category ?? "").localeCompare(b.m.category ?? "", "tr") || a.m.name.localeCompare(b.m.name, "tr"));
  const value = rows.reduce((s, r) => s + Math.max(0, r.current) * (r.price ?? 0), 0);
  const negative = rows.filter((r) => r.current < -1e-9).length;

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Stok durumu"
        subtitle="Mevcut = ilk mevcut (son sayım) + girişler − kesinleşmiş üretim emirlerindeki fiili sarflar ± sayım farkları. İlk mevcut / sayım, girildiği günün gün sonu stoğudur; sonraki günlerin hareketleri üzerine eklenir."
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
          <span className="label">Tarih itibarıyla</span>
          <input type="date" name="tarih" defaultValue={isoDay(asOf)} className="input" />
        </label>
        <label>
          <span className="label">Ara</span>
          <input name="q" defaultValue={String(sp.q ?? "")} className="input w-52" placeholder="Ad veya ERP kodu" />
        </label>
        <button className="btn">Göster</button>
      </form>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Hareketli malzeme" value={rows.length} />
        <Stat label="Stok değeri (son alış fiyatıyla)" value={formatTL(value)} />
        <Stat label="Eksiye düşen malzeme" value={<span className={negative ? "text-red-700" : ""}>{negative}</span>} hint="sayım veya giriş eksik olabilir" />
      </div>
      {unassigned > 0 && (
        <p className="mb-3 text-sm text-amber-800">{unassigned} kesinleşmiş üretim emrinde depo seçilmemiş; bu emirlerin sarfları stoktan düşülmedi.</p>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Malzeme</th>
              <th>Kategori</th>
              <th className="text-right">İlk mevcut</th>
              <th>Sayım tarihi</th>
              <th className="text-right">+ Giriş</th>
              <th className="text-right">− Sarf</th>
              <th className="text-right">± Sayım farkı</th>
              <th className="text-right">Mevcut</th>
              <th>Birim</th>
              <th className="text-right">Değer</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="text-center text-stone-500">
                  Bu depoda henüz hareket yok.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.materialId} className={r.current < -1e-9 ? "bg-red-50" : ""}>
                <td>
                  <Link className="link" href={`/malzemeler/${r.materialId}`}>
                    {r.m.erpCode && <span className="mr-1 font-mono text-xs text-stone-500">{r.m.erpCode}</span>}
                    {r.m.name}
                  </Link>
                </td>
                <td className="text-stone-600">{r.m.category}</td>
                <td className="text-right tabular-nums">{r.baseDate ? formatNum(r.baseQty, 3) : "–"}</td>
                <td className="text-xs text-stone-500">{r.baseDate ? formatDateTR(r.baseDate) : "sayım yok"}</td>
                <td className="text-right tabular-nums text-brand-700">{r.receipts ? formatNum(r.receipts, 3) : ""}</td>
                <td className="text-right tabular-nums text-red-700">{r.consumption ? formatNum(r.consumption, 3) : ""}</td>
                <td className={`text-right tabular-nums ${r.adjustment < 0 ? "text-red-700" : "text-brand-700"}`}>
                  {r.adjustment ? `${r.adjustment > 0 ? "+" : ""}${formatNum(r.adjustment, 3)}` : ""}
                </td>
                <td className="text-right font-semibold tabular-nums">
                  <Link className="link" href={`/stok/ekstre?depo=${warehouse.id}&malzeme=${r.materialId}`} title="Stok ekstresi">
                    {formatNum(r.current, 3)}
                  </Link>
                </td>
                <td className="text-stone-600">{r.m.unit}</td>
                <td className="text-right tabular-nums">{r.price != null && r.current > 0 ? formatTL(r.current * r.price) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
