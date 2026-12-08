"use client";
import { UnmatchedLinker } from "@/components/unmatched-linker";
import { useActionState } from "react";
import { uploadPrices, type PriceImportState } from "@/app/actions/imports";
import { SubmitButton } from "@/components/form-status";

export function PriceUploadForm({ today }: { today: string }) {
  const [state, action] = useActionState<PriceImportState, FormData>(uploadPrices, undefined);
  const r = state?.result;
  return (
    <div>
      <form action={action} className="flex flex-wrap items-end gap-3">
        <label>
          <span className="label">Fiyat dosyası (.xlsx veya .csv)</span>
          <input type="file" name="file" accept=".xlsx,.xlsm,.csv,.txt" className="input" required />
        </label>
        <label>
          <span className="label">Dosyada tarih yoksa geçerlilik tarihi</span>
          <input type="date" name="date" defaultValue={today} className="input" />
        </label>
        <SubmitButton pendingText="Aktarılıyor…">Fiyatları aktar</SubmitButton>
      </form>
      {state?.error && <p className="mt-3 text-sm text-red-600">{state.error}</p>}
      {r && (
        <div className="mt-4 space-y-2 rounded-md bg-stone-50 p-3 text-sm">
          <p>
            <b>{r.rowCount}</b> satır okundu, <b className="text-brand-700">{r.matched}</b> fiyat kaydedildi
            {r.converted > 0 && <> ({r.converted} tanesi alış biriminden reçete birimine çevrildi)</>}.
          </p>
          <UnmatchedLinker rows={r.unmatched} />
          {r.errors.length > 0 && (
            <details>
              <summary className="cursor-pointer text-red-700">{r.errors.length} satırda sorun var</summary>
              <ul className="mt-1 list-inside list-disc text-xs">
                {r.errors.slice(0, 100).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
