import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { isoDay } from "@/lib/text";
import { ReceiptEntry } from "./client";

export const metadata = { title: "Yeni malzeme girişi – Menü Yönetimi" };

export default async function YeniGirisPage() {
  const [warehouses, materials] = await Promise.all([
    db.warehouse.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.material.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, unit: true, erpCode: true } }),
  ]);
  return (
    <div className="max-w-6xl">
      <PageHeader
        back={{ href: "/girisler", label: "Malzeme girişleri" }}
        title="Yeni malzeme girişi"
        subtitle="Logo'dan hazırladığınız pivot tabloyu yükleyin: malzeme kodu, miktar, birim fiyat ve tutar (KDV hariç). Önizlemede kontrol edip kaydedin."
      />
      {warehouses.length === 0 ? (
        <p className="text-sm">
          Önce bir depo tanımlayın:{" "}
          <Link className="link" href="/stok">
            Depo ilk mevcut
          </Link>
        </p>
      ) : (
        <ReceiptEntry warehouses={warehouses} materials={materials} today={isoDay(new Date())} />
      )}
      <div className="card mt-6 text-sm text-stone-700">
        <h2 className="mb-1 font-semibold text-stone-900">Dosya nasıl olmalı?</h2>
        <ul className="list-inside list-disc space-y-1">
          <li>
            Başlık satırı olmalı. Gerekli: <b>Malzeme Kodu</b> (veya <b>Malzeme Adı</b>), <b>Miktar</b> ve <b>Birim Fiyat</b> ya da <b>Tutar</b>. Biri eksikse diğerinden
            hesaplanır.
          </li>
          <li>İsteğe bağlı: <b>Tarih</b> ve <b>Birim</b>. Tarih yoksa yukarıda seçtiğiniz tarih kullanılır.</li>
          <li>&quot;Toplam&quot; ve &quot;Genel Toplam&quot; satırları otomatik atlanır. Değerler KDV hariç olmalı.</li>
          <li>Birim, malzeme kartındaki alış birimiyse (örn. KOLİ) miktar ve fiyat reçete birimine çevrilir.</li>
        </ul>
      </div>
    </div>
  );
}
