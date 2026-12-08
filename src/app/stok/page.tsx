import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { formatDateTR, isoDay, parseDate } from "@/lib/text";
import { loadPriceBook, priceAt } from "@/lib/cost";
import { NewWarehouseForm, StockTable, StockUploadForm } from "./client";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Depo ilk mevcut – Menü Yönetimi" };

export default async function StokPage({ searchParams }: PageProps<"/stok">) {
  const sp = await searchParams;
  const warehouses = await db.warehouse.findMany({ where: { active: true }, orderBy: { name: "asc" } });

  if (warehouses.length === 0) {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Depo ilk mevcut" subtitle="Depodaki açılış stoklarını (ilk mevcutları) malzeme bazında girersiniz." />
        <div className="card">
          <p className="mb-3 text-sm">Başlamak için önce bir depo tanımlayın. Birden fazla depo (örn. Merkez Depo, Soğuk Hava) ekleyebilirsiniz.</p>
          <NewWarehouseForm suggest="Ana Depo" />
        </div>
      </div>
    );
  }

  const warehouse = warehouses.find((w) => w.id === Number(sp.depo)) ?? warehouses[0];
  const now = new Date();
  const date = parseDate(String(sp.tarih ?? "")) ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const day = isoDay(date);
  const q = String(sp.q ?? "").trim();
  const sadece = sp.sadece === "girilen";

  const where: Prisma.MaterialWhereInput = { active: true };
  if (q) where.OR = [{ name: { contains: q, mode: "insensitive" } }, { erpCode: { contains: q, mode: "insensitive" } }];
  if (sadece) where.stockCounts = { some: { warehouseId: warehouse.id, date } };

  const [materials, counts, history] = await Promise.all([
    db.material.findMany({ where, orderBy: [{ category: "asc" }, { name: "asc" }] }),
    db.stockCount.findMany({ where: { warehouseId: warehouse.id, date } }),
    db.stockCount.groupBy({ by: ["date"], where: { warehouseId: warehouse.id }, _count: true, orderBy: { date: "desc" }, take: 12 }),
  ]);
  const book = await loadPriceBook(materials.map((m) => m.id), date);
  const qtyOf = new Map(counts.map((c) => [c.materialId, Number(c.quantity)]));

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Depo ilk mevcut"
        subtitle="Sistemin açılacağı günden bir önceki günün gün sonu sayımını girin; sonraki günlerin girişleri ve sarfları bunun üzerine işlenir. Miktarlar malzemenin reçete biriminde (kg, litre, adet…) girilir."
      />

      <div className="card mb-4 space-y-4">
        <form className="flex flex-wrap items-end gap-2">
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
            <span className="label">Sayım tarihi (gün sonu)</span>
            <input type="date" name="tarih" defaultValue={day} className="input" />
          </label>
          <label>
            <span className="label">Ara</span>
            <input name="q" defaultValue={q} placeholder="Ad veya ERP kodu" className="input w-52" />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="sadece" value="girilen" defaultChecked={sadece} /> Yalnız girilenler
          </label>
          <button className="btn">Göster</button>
        </form>
        {history.length > 0 && (
          <p className="text-xs text-stone-600">
            {warehouse.name} için kayıtlı sayımlar:{" "}
            {history.map((h, i) => (
              <span key={h.date.toISOString()}>
                {i > 0 && " · "}
                <Link className="link" href={`/stok?depo=${warehouse.id}&tarih=${isoDay(h.date)}`}>
                  {formatDateTR(h.date)} ({h._count} kalem)
                </Link>
              </span>
            ))}
          </p>
        )}
        <details>
          <summary className="cursor-pointer text-sm font-medium">Excel / CSV dosyasından toplu yükle</summary>
          <div className="mt-3">
            <p className="mb-2 text-xs text-stone-600">
              Dosyada <b>Stok Kodu</b> (veya <b>Malzeme Adı</b>) ve <b>Miktar</b> sütunları olmalı. İsteğe bağlı <b>Birim</b> sütunu alış birimiyse (örn. KOLİ)
              miktar reçete birimine çevrilir. Logo&apos;dan alınan stok durum raporu da kullanılabilir. Kayıtlar yukarıda seçili depo ve tarihe yazılır.
            </p>
            <StockUploadForm warehouseId={warehouse.id} date={day} />
          </div>
        </details>
        <details>
          <summary className="cursor-pointer text-sm font-medium">+ Yeni depo</summary>
          <div className="mt-3">
            <NewWarehouseForm />
          </div>
        </details>
      </div>

      <StockTable
        key={`${warehouse.id}-${day}-${q}-${sadece}`}
        warehouseId={warehouse.id}
        date={day}
        rows={materials.map((m) => ({
          id: m.id,
          name: m.name,
          category: m.category,
          unit: m.unit,
          erpCode: m.erpCode,
          qty: qtyOf.get(m.id) ?? null,
          price: priceAt(book, m.id, date),
        }))}
      />
    </div>
  );
}
