import { db } from "@/lib/db";
import { parseDate } from "@/lib/text";

/** Malzeme listesiyle (ve varsa girilmiş miktarlarla) dolu sayım şablonu */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const warehouseId = Number(url.searchParams.get("depo")) || 0;
  const date = parseDate(url.searchParams.get("tarih") ?? "");
  const [materials, counts] = await Promise.all([
    db.material.findMany({ where: { active: true }, orderBy: [{ category: "asc" }, { name: "asc" }] }),
    warehouseId && date ? db.stockCount.findMany({ where: { warehouseId, date } }) : Promise.resolve([]),
  ]);
  const qty = new Map(counts.map((c) => [c.materialId, String(Number(c.quantity)).replace(".", ",")]));
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = ["Malzeme Kodu;Malzeme Adı;Kategori;Miktar;Birim"];
  for (const m of materials) lines.push([m.erpCode ?? "", m.name, m.category ?? "", qty.get(m.id) ?? "", m.unit].map(esc).join(";"));
  return new Response("﻿" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="depo-sayim-sablonu.csv"' },
  });
}
