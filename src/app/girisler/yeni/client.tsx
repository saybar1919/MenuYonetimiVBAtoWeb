"use client";
import { useActionState, useMemo, useState, useTransition } from "react";
import { previewReceipt, saveReceipt, type PreviewState } from "@/app/actions/receipts";
import type { ReceiptPreviewRow } from "@/lib/receipt-import";
import { SubmitButton } from "@/components/form-status";
import { formatNum, formatTL, parseNumber } from "@/lib/text";

type Mat = { id: number; name: string; unit: string; erpCode: string | null };
type Row = {
  key: number;
  source: string; // dosyadaki kod / ad
  fileCode: string | null;
  fileName: string | null;
  autoMatched: boolean; // dosyadan otomatik eşleşti mi
  materialId: number | null;
  date: string;
  qty: string;
  price: string;
  amount: string;
  rawQty: number | null;
  rawUnit: string | null;
  rawPrice: number | null;
  note: string | null;
};

const s = (n: number) => String(Number(n.toFixed(4))).replace(".", ",");

function fromPreview(rows: ReceiptPreviewRow[]): Row[] {
  return rows.map((r, i) => ({
    key: i,
    source: [r.code, r.name].filter(Boolean).join(" – "),
    fileCode: r.code || null,
    fileName: r.name || null,
    autoMatched: r.materialId !== null,
    materialId: r.materialId,
    date: r.date,
    qty: s(r.quantity),
    price: s(r.unitPrice),
    amount: s(r.amount),
    rawQty: r.rawQty,
    rawUnit: r.rawUnit,
    rawPrice: r.rawPrice,
    note: [r.converted ? `${formatNum(r.rawQty, 3)} ${r.rawUnit ?? "alış birimi"} çevrildi` : null, r.warning].filter(Boolean).join(" · ") || null,
  }));
}

export function ReceiptEntry({ warehouses, materials, today }: { warehouses: { id: number; name: string }[]; materials: Mat[]; today: string }) {
  const [preview, action] = useActionState<PreviewState, FormData>(previewReceipt, undefined);
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? 0);
  const [date, setDate] = useState(today);
  const [manual, setManual] = useState(false);

  return (
    <div className="space-y-4">
      <div className="card grid gap-4 md:grid-cols-[auto_1fr]">
        <div className="flex flex-wrap items-end gap-3">
          <label>
            <span className="label">Giriş yapılan depo</span>
            <select className="input w-48" value={warehouseId} onChange={(e) => setWarehouseId(Number(e.target.value))}>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">Dosyada tarih yoksa giriş tarihi</span>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <form action={action} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="date" value={date} />
          <label>
            <span className="label">Logo pivot tablosu (.xlsx veya .csv)</span>
            <input type="file" name="file" accept=".xlsx,.xlsm,.csv,.txt" className="input" required />
          </label>
          <SubmitButton className="btn" pendingText="Okunuyor…">
            Dosyayı oku
          </SubmitButton>
          <button type="button" className="btn" onClick={() => setManual(true)}>
            Elle giriş yap
          </button>
        </form>
      </div>
      {preview?.error && <p className="text-sm text-red-600">{preview.error}</p>}
      {(preview?.rows || manual) && (
        <LinesEditor
          key={preview?.rows ? preview.fileName + String(preview.rows.length) : "manual"}
          initial={preview?.rows ? fromPreview(preview.rows) : []}
          fileErrors={preview?.errors ?? []}
          fileName={preview?.fileName ?? null}
          materials={materials}
          warehouseId={warehouseId}
          defaultDate={date}
        />
      )}
    </div>
  );
}

function LinesEditor({
  initial,
  fileErrors,
  fileName,
  materials,
  warehouseId,
  defaultDate,
}: {
  initial: Row[];
  fileErrors: string[];
  fileName: string | null;
  materials: Mat[];
  warehouseId: number;
  defaultDate: string;
}) {
  const [rows, setRows] = useState<Row[]>(initial.length ? initial : [blank(0, defaultDate)]);
  const [seq, setSeq] = useState(initial.length + 1);
  const [updatePrices, setUpdatePrices] = useState(true);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const byId = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const byName = useMemo(() => new Map(materials.map((m) => [m.name.toLocaleUpperCase("tr-TR"), m])), [materials]);

  const upd = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const parsed = rows.map((r) => {
    const q = parseNumber(r.qty) ?? 0;
    const p = parseNumber(r.price);
    const a = parseNumber(r.amount);
    return { ...r, q, p: p ?? (a !== null && q ? a / q : 0), a: a ?? (p ?? 0) * q };
  });
  const ok = parsed.filter((r) => r.materialId && r.q);
  const unmatched = parsed.filter((r) => !r.materialId).length;
  const total = ok.reduce((sum, r) => sum + r.a, 0);

  const save = () =>
    start(async () => {
      setError(null);
      const res = await saveReceipt({
        warehouseId,
        fileName,
        note,
        updatePrices,
        lines: ok.map((r) => ({
          materialId: r.materialId!,
          date: r.date,
          quantity: r.q,
          unitPrice: r.p,
          amount: r.a,
          rawQty: r.rawQty,
          rawUnit: r.rawUnit,
          rawPrice: r.rawPrice,
          // elle eşleştirilen dosya satırı: kod/ad hatırlansın
          remember: !r.autoMatched && (r.fileCode || r.fileName) ? { code: r.fileCode, name: r.fileName } : null,
        })),
      });
      if (res?.error) setError(res.error);
    });

  return (
    <div className="space-y-3">
      {fileErrors.length > 0 && (
        <details className="text-sm text-red-700">
          <summary className="cursor-pointer">{fileErrors.length} satır okunamadı</summary>
          <ul className="list-inside list-disc text-xs">
            {fileErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </details>
      )}
      {unmatched > 0 && (
        <p className="text-sm text-amber-800">
          {unmatched} satır hiçbir malzeme kartıyla eşleşmedi (sarı satırlar). Malzeme kartını listeden seçin ya da satırı silin; eşleşmeyen satırlar kaydedilmez.
          Seçtiğiniz eşleştirme kaydedilince hatırlanır; aynı kod bir sonraki dosyada otomatik eşleşir.
        </p>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Dosyadaki malzeme</th>
              <th className="min-w-56">Malzeme kartı</th>
              <th>Tarih</th>
              <th className="text-right">Miktar</th>
              <th>Birim</th>
              <th className="text-right">Birim fiyat (KDV hariç)</th>
              <th className="text-right">Tutar</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {parsed.map((r) => {
              const m = r.materialId ? byId.get(r.materialId) : null;
              return (
                <tr key={r.key} className={m ? "" : "bg-amber-50"}>
                  <td className="text-xs text-stone-600">
                    {r.source}
                    {r.note && <div className="text-amber-700">{r.note}</div>}
                  </td>
                  <td>
                    <input
                      className="input py-1 text-xs"
                      list="receipt-materials"
                      defaultValue={m?.name ?? ""}
                      placeholder="malzeme seçin…"
                      onChange={(e) => {
                        const found = byName.get(e.target.value.trim().toLocaleUpperCase("tr-TR"));
                        upd(r.key, { materialId: found?.id ?? null });
                      }}
                    />
                  </td>
                  <td>
                    <input type="date" className="input py-1 text-xs" value={r.date} onChange={(e) => upd(r.key, { date: e.target.value })} />
                  </td>
                  <td>
                    <input className="input w-24 py-1 text-right text-xs tabular-nums" value={r.qty} onChange={(e) => upd(r.key, { qty: e.target.value, amount: "" })} />
                  </td>
                  <td className="text-xs text-stone-600">{m?.unit}</td>
                  <td>
                    <input className="input w-28 py-1 text-right text-xs tabular-nums" value={r.price} onChange={(e) => upd(r.key, { price: e.target.value, amount: "" })} />
                  </td>
                  <td className="text-right text-xs tabular-nums">{formatTL(r.a)}</td>
                  <td>
                    <button type="button" className="btn btn-sm btn-danger" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                      Sil
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <datalist id="receipt-materials">
          {materials.map((m) => (
            <option key={m.id} value={m.name}>
              {m.erpCode ?? ""}
            </option>
          ))}
        </datalist>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            setRows([...rows, blank(seq, defaultDate)]);
            setSeq(seq + 1);
          }}
        >
          + Satır ekle
        </button>
        <span className="text-sm">
          Kaydedilecek: <b>{ok.length}</b> satır · Toplam tutar: <b>{formatTL(total)}</b> (KDV hariç)
        </span>
      </div>
      <div className="card space-y-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={updatePrices} onChange={(e) => setUpdatePrices(e.target.checked)} />
          Birim fiyatları malzemelerin son alış fiyatı olarak fiyat listesine de işle (maliyet hesapları bu fiyatları kullanır)
        </label>
        <label className="block">
          <span className="label">Not (isteğe bağlı)</span>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="örn. Aralık 1. hafta alımları" />
        </label>
        <div className="flex items-center gap-3">
          <button className="btn btn-primary" onClick={save} disabled={pending || ok.length === 0}>
            {pending ? "Kaydediliyor…" : "Girişi kaydet"}
          </button>
          {error && <span className="text-sm text-red-600">{error}</span>}
        </div>
      </div>
    </div>
  );
}

function blank(key: number, date: string): Row {
  return { key, source: "elle", fileCode: null, fileName: null, autoMatched: false, materialId: null, date, qty: "", price: "", amount: "", rawQty: null, rawUnit: null, rawPrice: null, note: null };
}
