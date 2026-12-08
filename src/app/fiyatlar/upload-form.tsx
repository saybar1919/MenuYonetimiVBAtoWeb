"use client";
import Link from "next/link";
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
          {r.unmatched.length > 0 && (
            <div>
              <p className="font-medium text-amber-800">
                {r.unmatched.length} stok kodu hiçbir malzeme kartıyla eşleşmedi. Bu kodları ilgili malzemenin kartına yazarsanız bir sonraki aktarımda
                fiyatı alınır:
              </p>
              <ul className="mt-1 max-h-48 list-inside list-disc overflow-auto font-mono text-xs">
                {r.unmatched.map((u) => (
                  <li key={u.code}>
                    {u.code}
                    {u.name && <span className="font-sans text-stone-500"> – {u.name}</span>}
                  </li>
                ))}
              </ul>
              <Link href="/malzemeler?filtre=erpsiz" className="link text-xs">
                ERP kodu eksik malzemeleri göster →
              </Link>
            </div>
          )}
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
