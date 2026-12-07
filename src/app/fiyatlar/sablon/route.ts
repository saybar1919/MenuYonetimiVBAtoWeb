import { db } from "@/lib/db";
import { isoDay } from "@/lib/text";

/** ERP kodu girilmiş malzemelerle doldurulmuş örnek fiyat şablonu (Excel'de açılabilir, ; ayraçlı) */
export async function GET() {
  const materials = await db.material.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  const today = isoDay(new Date()).split("-").reverse().join(".");
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = ["Stok Kodu;Malzeme Adı;Net Birim Fiyat;Birim;Tarih"];
  for (const m of materials) {
    lines.push([m.erpCode ?? "", m.name, "", m.purchaseUnit ?? m.unit, today].map(esc).join(";"));
  }
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="fiyat-sablonu.csv"',
    },
  });
}
