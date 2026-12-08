import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { UNITS } from "@/lib/units";

/** Malzeme kartları ana listesi (Excel). Doldurulup "Malzemeler > Excel'den al" ile geri yüklenir. */
export async function GET() {
  const [materials, prices] = await Promise.all([
    db.material.findMany({ orderBy: [{ active: "desc" }, { category: "asc" }, { name: "asc" }] }),
    db.materialPrice.findMany({ distinct: ["materialId"], orderBy: [{ materialId: "asc" }, { date: "desc" }], select: { materialId: true, unitPrice: true } }),
  ]);
  const price = new Map(prices.map((p) => [p.materialId, Number(p.unitPrice)]));
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Malzeme Kartları");
  ws.columns = [
    { header: "Sistem No", key: "id", width: 10 },
    { header: "Malzeme Kodu", key: "code", width: 18 },
    { header: "Malzeme Adı", key: "name", width: 40 },
    { header: "Birim", key: "unit", width: 12 },
    { header: "Kategori", key: "category", width: 18 },
    { header: "Alış Birimi", key: "purchaseUnit", width: 12 },
    { header: "Alış Çarpanı", key: "factor", width: 12 },
    { header: "Aktif", key: "active", width: 8 },
    { header: "Son Fiyat (bilgi)", key: "price", width: 14 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const m of materials) {
    ws.addRow({
      id: m.id,
      code: m.erpCode ?? "",
      name: m.name,
      unit: m.unit,
      category: m.category ?? "",
      purchaseUnit: m.purchaseUnit ?? "",
      factor: m.purchaseUnit ? Number(m.purchaseFactor) : "",
      active: m.active ? "EVET" : "HAYIR",
      price: price.get(m.id) ?? "",
    });
  }
  // Birim sütununa açılır liste
  const list = `"${UNITS.join(",")}"`;
  for (let r = 2; r <= Math.max(materials.length + 200, 500); r++) {
    ws.getCell(`D${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [list] };
    ws.getCell(`F${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [list] };
  }
  const info = wb.addWorksheet("Açıklama");
  [
    "Bu dosya malzeme kartlarının ana listesidir.",
    "Sistem No: değiştirmeyin; satırın hangi karta ait olduğunu gösterir. Yeni kart için boş bırakın.",
    "Malzeme Kodu: zorunlu ve tekil (Logo stok kodu). Tüm aktarımlar bu koda göre eşleşir.",
    "Birim / Alış Birimi: açılır listeden seçin. Alış Çarpanı: 1 alış biriminde kaç birim var (örn. 1 KOLİ = 12 KİLOGRAM ise 12).",
    "Aktif: EVET / HAYIR. Son Fiyat yalnız bilgi içindir, geri yüklemede dikkate alınmaz.",
  ].forEach((t) => info.addRow([t]));
  info.getColumn(1).width = 110;
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="malzeme-kartlari.xlsx"',
    },
  });
}
