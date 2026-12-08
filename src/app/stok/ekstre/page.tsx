import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader, Stat } from "@/components/ui";
import { materialMovements, type Movement } from "@/lib/stock";
import { formatDateTR, formatNum, formatTL, isoDay, parseDate } from "@/lib/text";

export const metadata = { title: "Stok ekstresi – Menü Yönetimi" };

const PAGE = 30;

const KIND_CLASS: Record<Movement["kind"], string> = {
  SAYIM: "badge",
  GİRİŞ: "badge badge-ok",
  ÜRETİM: "badge badge-err",
  "SAYIM FARKI": "badge badge-warn",
};

export default async function StokEkstrePage({ searchParams }: PageProps<"/stok/ekstre">) {
  const sp = await searchParams;
  const [warehouses, materials] = await Promise.all([
    db.warehouse.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.material.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, unit: true, erpCode: true } }),
  ]);
  const warehouse = warehouses.find((w) => w.id === Number(sp.depo)) ?? warehouses[0];
  const material = materials.find((m) => m.id === Number(sp.malzeme)) ?? null;
  const from = parseDate(String(sp.bas ?? ""));
  const to = parseDate(String(sp.bit ?? ""));

  const all = warehouse && material ? await materialMovements(warehouse.id, material.id) : [];
  // dönem öncesi hareketler devreden bakiyeye girer
  const before = from ? all.filter((m) => m.date < from) : [];
  const inRange = all.filter((m) => (!from || m.date >= from) && (!to || m.date <= to));
  const opening = before.length ? before[before.length - 1].balance : 0;
  const pages = Math.max(1, Math.ceil(inRange.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.sayfa) || pages)); // varsayılan: en güncel sayfa
  const rows = inRange.slice((page - 1) * PAGE, page * PAGE);
  const carried = (page - 1) * PAGE > 0 ? inRange[(page - 1) * PAGE - 1].balance : opening;
  const pageEnd = rows.length ? rows[rows.length - 1].balance : carried;
  const totalIn = inRange.reduce((s, m) => s + m.in, 0);
  const totalOut = inRange.reduce((s, m) => s + m.out, 0);
  const closing = inRange.length ? inRange[inRange.length - 1].balance : opening;

  const link = (p: number) => {
    const q = new URLSearchParams();
    if (warehouse) q.set("depo", String(warehouse.id));
    if (material) q.set("malzeme", String(material.id));
    if (from) q.set("bas", isoDay(from));
    if (to) q.set("bit", isoDay(to));
    q.set("sayfa", String(p));
    return `/stok/ekstre?${q}`;
  };

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Stok ekstresi"
        subtitle="Seçilen malzemenin depodaki tüm hareketleri tarih sırasıyla: ilk mevcut / sayım, girişler, üretim sarfları ve sayım farkları. Her satırda o ana kadarki kalan miktar gösterilir."
      />
      <form className="card mb-4 flex flex-wrap items-end gap-2">
        <label>
          <span className="label">Depo</span>
          <select name="depo" defaultValue={warehouse?.id} className="input w-40">
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Malzeme</span>
          <select name="malzeme" defaultValue={material?.id ?? ""} className="input w-80" required>
            <option value="">— Malzeme seçin —</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.erpCode ? ` (${m.erpCode})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Başlangıç</span>
          <input type="date" name="bas" defaultValue={from ? isoDay(from) : ""} className="input" />
        </label>
        <label>
          <span className="label">Bitiş</span>
          <input type="date" name="bit" defaultValue={to ? isoDay(to) : ""} className="input" />
        </label>
        <button className="btn btn-primary">Göster</button>
      </form>

      {!material ? (
        <p className="text-sm text-stone-600">Ekstresini görmek istediğiniz malzemeyi seçin.</p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Devreden" value={`${formatNum(opening, 3)} ${material.unit}`} hint={from ? `${formatDateTR(from)} öncesi` : "dönem başı"} />
            <Stat label="Toplam giriş" value={<span className="text-brand-700">{formatNum(totalIn, 3)}</span>} />
            <Stat label="Toplam çıkış" value={<span className="text-red-700">{formatNum(totalOut, 3)}</span>} />
            <Stat label="Kalan" value={`${formatNum(closing, 3)} ${material.unit}`} hint={to ? `${formatDateTR(to)} itibarıyla` : "son hareket itibarıyla"} />
          </div>
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Hareket</th>
                  <th>Açıklama</th>
                  <th className="text-right">Giriş</th>
                  <th className="text-right">Çıkış</th>
                  <th className="text-right">Kalan</th>
                  <th className="text-right">Birim fiyat</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-stone-50 text-stone-600">
                  <td colSpan={5} className="text-right text-xs">
                    {page > 1 ? "Önceki sayfadan devreden" : "Devreden bakiye"}
                  </td>
                  <td className="text-right font-medium tabular-nums">{formatNum(carried, 3)}</td>
                  <td />
                </tr>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center text-stone-500">
                      Bu dönemde hareket yok.
                    </td>
                  </tr>
                )}
                {rows.map((m, i) => (
                  <tr key={i} className={m.balance < -1e-9 ? "bg-red-50" : ""}>
                    <td className="tabular-nums">{formatDateTR(m.date)}</td>
                    <td>
                      <span className={KIND_CLASS[m.kind]}>{m.kind}</span>
                    </td>
                    <td className="text-sm">
                      {m.href ? (
                        <Link className="link" href={m.href}>
                          {m.description}
                        </Link>
                      ) : (
                        m.description
                      )}
                      {m.kind === "SAYIM" && (
                        <span className="block text-xs text-stone-500">
                          Sayılan: {formatNum(m.countQty!, 3)} {material.unit} (kalan bu miktara eşitlendi)
                        </span>
                      )}
                    </td>
                    <td className="text-right tabular-nums text-brand-700">{m.in ? formatNum(m.in, 3) : ""}</td>
                    <td className="text-right tabular-nums text-red-700">{m.out ? formatNum(m.out, 3) : ""}</td>
                    <td className="text-right font-medium tabular-nums">{formatNum(m.balance, 3)}</td>
                    <td className="text-right tabular-nums text-stone-600">{m.unitPrice != null ? formatTL(m.unitPrice) : ""}</td>
                  </tr>
                ))}
                <tr className="bg-stone-50 text-stone-600">
                  <td colSpan={5} className="text-right text-xs">
                    {page < pages ? "Sonraki sayfaya devreden" : "Kalan"}
                  </td>
                  <td className="text-right font-semibold tabular-nums">{formatNum(pageEnd, 3)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="mt-3 flex flex-wrap items-center gap-1 text-sm">
              <span className="mr-2 text-stone-600">Sayfa:</span>
              {Array.from({ length: pages }, (_, i) => i + 1).map((p) =>
                p === page ? (
                  <span key={p} className="rounded bg-brand-600 px-2 py-0.5 text-white">
                    {p}
                  </span>
                ) : (
                  <Link key={p} href={link(p)} className="rounded px-2 py-0.5 hover:bg-stone-200">
                    {p}
                  </Link>
                ),
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
