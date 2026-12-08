"use client";
import { useActionState, useState, useTransition } from "react";
import { createWarehouse, setStockCount, uploadStock, type FormState, type StockUploadState } from "@/app/actions/stock";
import { Message, SubmitButton } from "@/components/form-status";
import { formatTL } from "@/lib/text";

export function NewWarehouseForm({ suggest }: { suggest?: string }) {
  const [state, action] = useActionState<FormState, FormData>(createWarehouse, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label>
        <span className="label">Depo adı</span>
        <input name="name" defaultValue={suggest} className="input w-56" required />
      </label>
      <SubmitButton>Depo ekle</SubmitButton>
      <Message state={state} />
    </form>
  );
}

export function StockUploadForm({ warehouseId, date }: { warehouseId: number; date: string }) {
  const [state, action] = useActionState<StockUploadState, FormData>(uploadStock, undefined);
  const r = state?.result;
  return (
    <div>
      <form action={action} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="warehouseId" value={warehouseId} />
        <input type="hidden" name="date" value={date} />
        <label>
          <span className="label">Sayım dosyası (.xlsx veya .csv)</span>
          <input type="file" name="file" accept=".xlsx,.xlsm,.csv,.txt" className="input" required />
        </label>
        <SubmitButton pendingText="Aktarılıyor…">Dosyadan yükle</SubmitButton>
        <a href={`/stok/sablon?depo=${warehouseId}&tarih=${date}`} className="btn">
          Şablon indir (.csv)
        </a>
      </form>
      {state?.error && <p className="mt-2 text-sm text-red-600">{state.error}</p>}
      {r && (
        <div className="mt-3 rounded-md bg-stone-50 p-3 text-sm">
          <p>
            <b>{r.rowCount}</b> satır okundu, <b className="text-brand-700">{r.saved}</b> malzemenin miktarı kaydedildi
            {r.converted > 0 && <> ({r.converted} tanesi alış biriminden çevrildi)</>}.
          </p>
          {r.unmatched.length > 0 && (
            <p className="mt-1 text-amber-800">
              Eşleşmeyen {r.unmatched.length} satır: <span className="text-xs">{r.unmatched.join(", ")}</span>
            </p>
          )}
          {r.errors.length > 0 && <p className="mt-1 text-xs text-red-700">{r.errors.join(" · ")}</p>}
        </div>
      )}
    </div>
  );
}

type Row = { id: number; name: string; category: string | null; unit: string; erpCode: string | null; qty: number | null; price: number | null };

export function StockTable({ warehouseId, date, rows }: { warehouseId: number; date: string; rows: Row[] }) {
  const [qty, setQty] = useState<Record<number, number | null>>(() => Object.fromEntries(rows.map((r) => [r.id, r.qty])));
  const [saving, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const total = rows.reduce((s, r) => s + (qty[r.id] ?? 0) * (r.price ?? 0), 0);
  const entered = rows.filter((r) => qty[r.id] != null).length;

  const save = (r: Row, raw: string) => {
    const n = raw.trim() === "" ? null : Number(raw.replace(/\./g, "").replace(",", "."));
    if (n !== null && (!Number.isFinite(n) || n < 0)) {
      setError(`${r.name}: geçersiz miktar`);
      return;
    }
    if (n === (qty[r.id] ?? null)) return;
    setQty((q) => ({ ...q, [r.id]: n }));
    start(async () => {
      try {
        setError(null);
        await setStockCount({ warehouseId, materialId: r.id, date, quantity: raw });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Kaydedilemedi");
      }
    });
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-4 text-sm">
        <span>
          Girilen kalem: <b>{entered}</b> / {rows.length}
        </span>
        <span>
          Toplam değer (o tarihteki son alış fiyatıyla): <b>{formatTL(total)}</b>
        </span>
        <span className="ml-auto text-xs text-stone-500">{saving ? "Kaydediliyor…" : "Miktar kutusundan çıkınca otomatik kaydedilir."}</span>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Malzeme</th>
              <th>Kategori</th>
              <th>ERP kodu</th>
              <th className="w-40 text-right">Mevcut miktar</th>
              <th>Birim</th>
              <th className="text-right">Birim fiyat</th>
              <th className="text-right">Değer</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const q = qty[r.id];
              return (
                <tr key={r.id} className={q != null ? "bg-brand-50/40" : ""}>
                  <td className="font-medium">{r.name}</td>
                  <td className="text-stone-600">{r.category}</td>
                  <td className="font-mono text-xs text-stone-600">{r.erpCode}</td>
                  <td>
                    <input
                      className="input py-1 text-right tabular-nums"
                      inputMode="decimal"
                      defaultValue={q != null ? String(q).replace(".", ",") : ""}
                      placeholder="—"
                      onBlur={(e) => save(r, e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const inputs = [...document.querySelectorAll<HTMLInputElement>("tbody input")];
                          inputs[inputs.indexOf(e.currentTarget) + 1]?.focus();
                        }
                      }}
                    />
                  </td>
                  <td className="text-stone-600">{r.unit}</td>
                  <td className="text-right tabular-nums text-stone-600">{r.price != null ? formatTL(r.price, 4) : "–"}</td>
                  <td className="text-right tabular-nums">{q != null && r.price != null ? formatTL(q * r.price) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
