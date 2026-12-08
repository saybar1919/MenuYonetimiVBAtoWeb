import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader, Stat } from "@/components/ui";
import { deleteAdjustment } from "@/app/actions/adjustments";
import { formatDateTR, formatNum, formatTL } from "@/lib/text";

export default async function SayimFarkiDetay({ params }: PageProps<"/stok/fark/[id]">) {
  const id = Number((await params).id);
  const adj = await db.stockAdjustment.findUnique({
    where: { id },
    include: { warehouse: true, lines: { include: { material: true }, orderBy: { material: { name: "asc" } } } },
  });
  if (!adj) notFound();
  let plus = 0,
    minus = 0;
  for (const l of adj.lines) {
    const p = Number(l.unitPrice ?? 0);
    plus += Number(l.increase) * p;
    minus += Number(l.decrease) * p;
  }
  return (
    <div className="max-w-5xl">
      <PageHeader
        title={`Sayım farkı #${adj.id}`}
        back={{ href: `/stok/fark?depo=${adj.warehouseId}`, label: "Sayım farkı" }}
        subtitle={`${adj.warehouse.name} · ${formatDateTR(adj.date)}${adj.note ? ` · ${adj.note}` : ""}`}
      />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <Stat label="Kalem" value={adj.lines.length} />
        <Stat label="Artan (tutar)" value={<span className="text-brand-700">{formatTL(plus)}</span>} />
        <Stat label="Azalan (tutar)" value={<span className="text-red-700">{formatTL(minus)}</span>} />
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Malzeme adı</th>
              <th className="text-right">Miktar (kayıt anında)</th>
              <th>Birim</th>
              <th className="text-right">Birim fiyat</th>
              <th className="text-right">Artacak</th>
              <th className="text-right">Azalacak</th>
              <th className="text-right">Fark tutarı</th>
            </tr>
          </thead>
          <tbody>
            {adj.lines.map((l) => {
              const diff = Number(l.increase) - Number(l.decrease);
              return (
                <tr key={l.id}>
                  <td>
                    <Link className="link" href={`/stok/ekstre?depo=${adj.warehouseId}&malzeme=${l.materialId}`}>
                      {l.material.erpCode && <span className="mr-1 font-mono text-xs text-stone-500">{l.material.erpCode}</span>}
                      {l.material.name}
                    </Link>
                  </td>
                  <td className="text-right tabular-nums">{formatNum(Number(l.systemQty), 3)}</td>
                  <td className="text-stone-600">{l.material.unit}</td>
                  <td className="text-right tabular-nums">{l.unitPrice != null ? formatTL(Number(l.unitPrice)) : ""}</td>
                  <td className="text-right tabular-nums text-brand-700">{Number(l.increase) ? formatNum(Number(l.increase), 3) : ""}</td>
                  <td className="text-right tabular-nums text-red-700">{Number(l.decrease) ? formatNum(Number(l.decrease), 3) : ""}</td>
                  <td className="text-right tabular-nums">{l.unitPrice != null ? formatTL(diff * Number(l.unitPrice)) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <form action={deleteAdjustment} className="mt-4">
        <input type="hidden" name="id" value={adj.id} />
        <button className="text-sm text-red-600 hover:underline">Bu sayım farkı fişini sil (stok etkisi geri alınır)</button>
      </form>
    </div>
  );
}
