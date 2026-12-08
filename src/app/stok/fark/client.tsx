"use client";
import { useActionState, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { readAdjustmentFile, saveAdjustment, type AdjustmentFileState } from "@/app/actions/adjustments";
import { SubmitButton } from "@/components/form-status";
import { formatNum, formatTL } from "@/lib/text";

type Row = { id: number; name: string; category: string | null; unit: string; erpCode: string | null; stock: number; price: number | null };

const num = (s: string) => {
  const t = s.trim();
  if (!t) return 0;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
const fmtInput = (n: number) => (n ? String(Math.round(n * 1000) / 1000).replace(".", ",") : "");

export function AdjustmentTable({ warehouseId, date, rows }: { warehouseId: number; date: string; rows: Row[] }) {
  const router = useRouter();
  const [inc, setInc] = useState<Record<number, string>>({});
  const [dec, setDec] = useState<Record<number, string>>({});
  const [q, setQ] = useState("");
  const [onlyStock, setOnlyStock] = useState(false);
  const [onlyEntered, setOnlyEntered] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const [fileState, fileAction] = useActionState<AdjustmentFileState, FormData>(readAdjustmentFile, undefined);

  // dosyadan okunan değerleri tabloya doldur (her okuma bir kez)
  const [appliedNonce, setAppliedNonce] = useState<number | undefined>(undefined);
  if (fileState?.values && fileState.nonce !== appliedNonce) {
    const v = fileState.values;
    setAppliedNonce(fileState.nonce);
    setInc((cur) => ({ ...cur, ...Object.fromEntries(Object.entries(v).map(([id, x]) => [id, fmtInput(x.increase)])) }));
    setDec((cur) => ({ ...cur, ...Object.fromEntries(Object.entries(v).map(([id, x]) => [id, fmtInput(x.decrease)])) }));
    setOnlyEntered(true);
  }

  const entered = (id: number) => num(inc[id] ?? "") !== 0 || num(dec[id] ?? "") !== 0;
  const visible = useMemo(() => {
    const f = q.toLocaleUpperCase("tr-TR");
    return rows.filter(
      (r) =>
        (!f || r.name.toLocaleUpperCase("tr-TR").includes(f) || (r.erpCode ?? "").toLocaleUpperCase("tr-TR").includes(f)) &&
        (!onlyStock || Math.abs(r.stock) > 1e-9) &&
        (!onlyEntered || entered(r.id)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, rows, onlyStock, onlyEntered, inc, dec]);

  let plus = 0,
    minus = 0,
    count = 0;
  for (const r of rows) {
    const a = num(inc[r.id] ?? ""),
      b = num(dec[r.id] ?? "");
    if (a || b) count++;
    plus += (a || 0) * (r.price ?? 0);
    minus += (b || 0) * (r.price ?? 0);
  }

  const save = () => {
    setError(null);
    const lines = rows.filter((r) => entered(r.id)).map((r) => ({ materialId: r.id, increase: inc[r.id] ?? "", decrease: dec[r.id] ?? "" }));
    start(async () => {
      const res = await saveAdjustment({ warehouseId, date, note, lines });
      if (res.error) setError(res.error);
      else router.push(`/stok/fark/${res.id}`);
    });
  };

  return (
    <div className="space-y-3">
      <details className="card">
        <summary className="cursor-pointer text-sm font-medium">Excel / CSV dosyasından doldur</summary>
        <form action={fileAction} className="mt-3 flex flex-wrap items-end gap-2">
          <label>
            <span className="label">Dosya (.xlsx veya .csv)</span>
            <input type="file" name="file" accept=".xlsx,.xlsm,.csv,.txt" className="input" required />
          </label>
          <SubmitButton className="btn" pendingText="Okunuyor…">
            Tabloya doldur
          </SubmitButton>
        </form>
        <p className="mt-2 text-xs text-stone-600">
          Sütunlar: <b>Malzeme Adı</b> (veya <b>Stok Kodu</b>), <b>Artacak</b>, <b>Azalacak</b>. Tek bir artı/eksi işaretli <b>Fark</b> sütunu da olur.
          Dosya hemen kaydedilmez; değerler aşağıdaki tabloya yazılır, kontrol edip kaydedersiniz.
        </p>
        {fileState?.error && <p className="mt-2 text-sm text-red-600">{fileState.error}</p>}
        {fileState?.values && (
          <p className="mt-2 text-sm">
            {fileState.rowCount} satır okundu, {Object.keys(fileState.values).length} malzeme tabloya dolduruldu.
            {fileState.unmatched && fileState.unmatched.length > 0 && (
              <span className="block text-amber-800">
                Eşleşmeyen {fileState.unmatched.length} satır: <span className="text-xs">{fileState.unmatched.join(", ")}</span>
              </span>
            )}
          </p>
        )}
      </details>

      <div className="card flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Malzeme ara…" className="input w-56" />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={onlyStock} onChange={(e) => setOnlyStock(e.target.checked)} /> Yalnız stoğu olanlar
        </label>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={onlyEntered} onChange={(e) => setOnlyEntered(e.target.checked)} /> Yalnız girilenler
        </label>
        <span className="text-sm text-stone-600">
          {count} kalem · <span className="text-brand-700">+{formatTL(plus)}</span> · <span className="text-red-700">−{formatTL(minus)}</span>
        </span>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Malzeme adı</th>
              <th className="text-right">Miktar (sistem)</th>
              <th>Birim</th>
              <th className="text-right">Birim fiyat</th>
              <th className="w-28 text-right">Artacak</th>
              <th className="w-28 text-right">Azalacak</th>
              <th className="text-right">Yeni miktar</th>
              <th className="text-right">Fark tutarı</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const a = num(inc[r.id] ?? ""),
                b = num(dec[r.id] ?? "");
              const bad = Number.isNaN(a) || Number.isNaN(b) || a < 0 || b < 0;
              const diff = (a || 0) - (b || 0);
              return (
                <tr key={r.id} className={entered(r.id) ? "bg-amber-50" : ""}>
                  <td>
                    <Link className="link" href={`/stok/ekstre?depo=${warehouseId}&malzeme=${r.id}`} title="Stok ekstresi">
                      {r.name}
                    </Link>
                    {r.erpCode && <span className="ml-1 text-xs text-stone-400">{r.erpCode}</span>}
                  </td>
                  <td className={`text-right tabular-nums ${r.stock < -1e-9 ? "text-red-700" : ""}`}>{formatNum(r.stock, 3)}</td>
                  <td className="text-stone-600">{r.unit}</td>
                  <td className="text-right tabular-nums">{r.price != null ? formatTL(r.price) : <span className="text-xs text-stone-400">yok</span>}</td>
                  <td>
                    <input
                      className={`input py-1 text-right ${bad ? "border-red-500" : ""}`}
                      inputMode="decimal"
                      value={inc[r.id] ?? ""}
                      onChange={(e) => setInc((x) => ({ ...x, [r.id]: e.target.value }))}
                    />
                  </td>
                  <td>
                    <input
                      className={`input py-1 text-right ${bad ? "border-red-500" : ""}`}
                      inputMode="decimal"
                      value={dec[r.id] ?? ""}
                      onChange={(e) => setDec((x) => ({ ...x, [r.id]: e.target.value }))}
                    />
                  </td>
                  <td className="text-right font-medium tabular-nums">{entered(r.id) && !bad ? formatNum(r.stock + diff, 3) : ""}</td>
                  <td className={`text-right tabular-nums ${diff > 0 ? "text-brand-700" : "text-red-700"}`}>
                    {entered(r.id) && !bad && r.price != null ? formatTL(diff * r.price) : ""}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center text-stone-500">
                  Gösterilecek malzeme yok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card flex flex-wrap items-end gap-3">
        <label className="grow">
          <span className="label">Açıklama (isteğe bağlı)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} className="input" placeholder="örn. Ay sonu sayımı" />
        </label>
        <button className="btn btn-primary" disabled={saving || count === 0} onClick={save}>
          {saving ? "Kaydediliyor…" : `Sayım farkını kaydet (${count} kalem)`}
        </button>
        {error && <p className="w-full text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}
