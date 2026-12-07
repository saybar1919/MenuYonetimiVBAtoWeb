import { PageHeader } from "@/components/ui";
import { ExcelImportForm } from "./form";

export const metadata = { title: "Excel'den aktar – Menü Yönetimi" };

export default function ExcelPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Excel'den aktar" subtitle="Mevcut MENÜ HAZIRLAMA Excel dosyasındaki verileri bu uygulamaya taşır." />
      <div className="card mb-6">
        <ExcelImportForm />
      </div>
      <div className="card text-sm text-stone-700">
        <h2 className="mb-2 font-semibold text-stone-900">Neler aktarılır?</h2>
        <ul className="list-inside list-disc space-y-1">
          <li>MALZEME FİYATLARI sayfasındaki malzemeler ve dolu aylık fiyatlar (ayın 1&apos;i tarihiyle)</li>
          <li>8 besin değeri sayfasındaki ürünler: kategori, tür, içerik, porsiyon gramı, 100 g besin değerleri</li>
          <li>REÇETELER sayfasındaki reçeteler: &quot;Temel&quot; adlı reçete kütüphanesine</li>
          <li>ÖNDEĞERLER sayfasındaki menü/kurum tanımları ve 1–25 vt sayfalarındaki kayıtlı günlük planlar</li>
        </ul>
        <p className="mt-3">
          Aktarım tekrar çalıştırılabilir: aynı adlı kayıtlar çoğaltılmaz, güncellenir. Temel kütüphanedeki reçeteler Excel&apos;deki haliyle yenilenir;
          diğer kütüphanelerde yaptığınız değişiklikler etkilenmez. Yazım farkları (çift boşluk, sondaki boşluk) aktarımda temizlenir.
        </p>
      </div>
    </div>
  );
}
