import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { formatDateTR, formatNum, formatTL } from "@/lib/text";
import { deleteReceipt } from "@/app/actions/receipts";

export default async function GirisPage({ params }: PageProps<"/girisler/[id]">) {
  const id = Number((await params).id);
  const r = await db.stockReceipt.findUnique({
    where: { id },
    include: { warehouse: true, lines: { include: { material: true }, orderBy: [{ date: "asc" }, { material: { name: "asc" } }] } },
  });
  if (!r) notFound();
  const total = r.lines.reduce((s, l) => s + Number(l.amount), 0);
  return (
    <div className="max-w-5xl">
      <PageHeader
        back={{ href: "/girisler", label: "Malzeme girişleri" }}
        title={`Giriş #${r.id} · ${r.warehouse.name}`}
        subtitle={
          <>
            {r.fileName ?? "Elle giriş"} · {r.lines.length} satır · Toplam {formatTL(total)} (KDV hariç)
            {r.updatePrices && " · Birim fiyatlar son alış fiyatı olarak işlendi"}
            {r.note && <> · {r.note}</>}
          </>
        }
      />
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Malzeme</th>
              <th className="text-right">Miktar</th>
              <th>Birim</th>
              <th className="text-right">Birim fiyat</th>
              <th className="text-right">Tutar</th>
              <th>Dosyadaki</th>
            </tr>
          </thead>
          <tbody>
            {r.lines.map((l) => (
              <tr key={l.id}>
                <td>{formatDateTR(l.date)}</td>
                <td>
                  <Link className="link" href={`/malzemeler/${l.materialId}`}>
                    {l.material.erpCode && <span className="mr-1 font-mono text-xs text-stone-500">{l.material.erpCode}</span>}
                    {l.material.name}
                  </Link>
                </td>
                <td className="text-right tabular-nums">{formatNum(Number(l.quantity), 3)}</td>
                <td className="text-stone-600">{l.material.unit}</td>
                <td className="text-right tabular-nums">{formatTL(Number(l.unitPrice), 4)}</td>
                <td className="text-right tabular-nums">{formatTL(Number(l.amount))}</td>
                <td className="text-xs text-stone-500">
                  {l.rawQty !== null && l.rawUnit ? `${formatNum(Number(l.rawQty), 3)} ${l.rawUnit} × ${formatNum(Number(l.rawPrice), 4)}` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form action={deleteReceipt} className="mt-6">
        <input type="hidden" name="id" value={r.id} />
        <button className="btn btn-sm btn-danger">Bu girişi sil</button>
        <span className="ml-2 text-xs text-stone-500">Stoktan düşülür. Fiyat listesine işlenen fiyatlar silinmez; gerekirse malzeme kartından silebilirsiniz.</span>
      </form>
    </div>
  );
}
