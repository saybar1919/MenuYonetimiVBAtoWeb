import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { isoDay } from "@/lib/text";
import { PriceUploadForm } from "./upload-form";

export const metadata = { title: "Fiyat aktarımı – Menü Yönetimi" };

export default async function FiyatlarPage() {
  const [imports, noErp, total] = await Promise.all([
    db.priceImport.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    db.material.count({ where: { active: true, erpCode: null } }),
    db.material.count({ where: { active: true } }),
  ]);
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Fiyat aktarımı"
        subtitle="Logo Tiger'dan alınan son alış fiyatı raporunu yükleyin. Fiyatlar malzeme kartındaki ERP koduyla eşleştirilir."
      />

      <div className="card mb-6">
        <PriceUploadForm today={isoDay(new Date())} />
      </div>

      <div className="card mb-6 text-sm">
        <h2 className="mb-2 font-semibold">Dosya nasıl olmalı?</h2>
        <ul className="list-inside list-disc space-y-1 text-stone-700">
          <li>
            İlk satırda başlıklar olmalı. Gerekli sütunlar: <b>Stok Kodu</b> ve <b>Net Birim Fiyat</b> (KDV hariç, iskontolar düşülmüş).
          </li>
          <li>
            İsteğe bağlı: <b>Tarih</b> (son alış tarihi) ve <b>Birim</b>. Tarih yoksa yukarıda seçtiğiniz tarih kullanılır.
          </li>
          <li>
            Malzeme kartında alış birimi tanımlıysa (örn. 1 KOLİ = 12 KİLOGRAM) fiyat otomatik olarak reçete birimine çevrilir.
          </li>
          <li>Aynı malzeme ve tarih için tekrar yükleme yapılırsa eski fiyatın üzerine yazılır. Geçmiş tarihli fiyatlar korunur.</li>
        </ul>
        <a href="/fiyatlar/sablon" className="btn mt-3">
          Örnek şablonu indir (.csv)
        </a>
        <p className="mt-3 text-xs text-stone-500">
          {total} aktif malzemenin {noErp} tanesinde ERP kodu yok. Bu malzemelere fiyat gelmez.
        </p>
      </div>

      <h2 className="mb-2 font-semibold">Aktarım geçmişi</h2>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Zaman</th>
              <th>Dosya</th>
              <th className="text-right">Satır</th>
              <th className="text-right">Kaydedilen</th>
              <th className="text-right">Eşleşmeyen kod</th>
            </tr>
          </thead>
          <tbody>
            {imports.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-stone-500">
                  Henüz aktarım yapılmadı.
                </td>
              </tr>
            )}
            {imports.map((i) => (
              <tr key={i.id}>
                <td>{i.createdAt.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}</td>
                <td>{i.fileName}</td>
                <td className="text-right">{i.rowCount}</td>
                <td className="text-right">{i.matchedCount}</td>
                <td className="text-right">{Array.isArray(i.unmatched) ? i.unmatched.length : 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
