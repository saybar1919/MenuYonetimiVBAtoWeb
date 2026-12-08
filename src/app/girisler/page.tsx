import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { formatDateTR, formatTL } from "@/lib/text";

export const metadata = { title: "Malzeme girişleri – Menü Yönetimi" };

export default async function GirislerPage() {
  const receipts = await db.stockReceipt.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { warehouse: true, lines: { select: { amount: true, date: true } } },
  });
  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Malzeme girişleri"
        subtitle="Depoya giren malzemeler (KDV hariç). Girişler stok durumuna eklenir; birim fiyatlar son alış fiyatı olarak da işlenebilir."
        actions={
          <Link href="/girisler/yeni" className="btn btn-primary">
            + Yeni giriş
          </Link>
        }
      />
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>No</th>
              <th>Kayıt zamanı</th>
              <th>Depo</th>
              <th>Giriş tarihleri</th>
              <th>Kaynak</th>
              <th className="text-right">Satır</th>
              <th className="text-right">Tutar (KDV hariç)</th>
            </tr>
          </thead>
          <tbody>
            {receipts.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center text-stone-500">
                  Henüz giriş yok.
                </td>
              </tr>
            )}
            {receipts.map((r) => {
              const dates = r.lines.map((l) => l.date.getTime());
              const min = dates.length ? new Date(Math.min(...dates)) : null;
              const max = dates.length ? new Date(Math.max(...dates)) : null;
              return (
                <tr key={r.id} className="hover:bg-stone-50">
                  <td>
                    <Link className="link font-medium" href={`/girisler/${r.id}`}>
                      #{r.id}
                    </Link>
                  </td>
                  <td>{r.createdAt.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}</td>
                  <td>{r.warehouse.name}</td>
                  <td>{min && max ? (min.getTime() === max.getTime() ? formatDateTR(min) : `${formatDateTR(min)} – ${formatDateTR(max)}`) : ""}</td>
                  <td className="text-xs text-stone-600">{r.fileName ?? "elle giriş"}</td>
                  <td className="text-right">{r.lines.length}</td>
                  <td className="text-right tabular-nums">{formatTL(r.lines.reduce((s, l) => s + Number(l.amount), 0))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
