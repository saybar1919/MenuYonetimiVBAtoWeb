"use client";
import { useActionState } from "react";
import { uploadWorkbook, type ExcelImportState } from "@/app/actions/imports";
import { SubmitButton } from "@/components/form-status";

export function ExcelImportForm() {
  const [state, action] = useActionState<ExcelImportState, FormData>(uploadWorkbook, undefined);
  const r = state?.report;
  return (
    <div>
      <form action={action} className="flex flex-wrap items-end gap-3">
        <label>
          <span className="label">MENÜ HAZIRLAMA dosyası (.xlsm)</span>
          <input type="file" name="file" accept=".xlsm,.xlsx" className="input" required />
        </label>
        <SubmitButton pendingText="Aktarılıyor… (bir dakika sürebilir)">Aktarımı başlat</SubmitButton>
      </form>
      {state?.error && <p className="mt-3 text-sm text-red-600">{state.error}</p>}
      {r && (
        <div className="mt-4 space-y-2 rounded-md bg-brand-50 p-3 text-sm">
          <p className="font-medium text-brand-800">Aktarım tamamlandı.</p>
          <ul className="list-inside list-disc">
            <li>{r.materials} malzeme, {r.prices} aylık fiyat</li>
            <li>{r.products} ürün (besin değeri sayfalarından)</li>
            <li>{r.recipes} reçete → &quot;Temel&quot; kitabı</li>
            <li>
              {r.menus} menü, {r.menuDays} kayıtlı menü günü
            </li>
          </ul>
          <Names title="Yalnız reçete sayfasında bulunan, ürün listesine eklenen ürünler" names={r.createdFromRecipesOnly} />
          <Names title="Yalnız kayıtlı planlarda bulunan, ürün listesine eklenen ürünler (reçetesiz)" names={r.createdFromPlansOnly} />
          <Names title="Reçetede geçip malzeme kartı olmayan malzemeler (bu reçete satırları aktarılmadı; kartını açıp aktarımı tekrarlayın)" names={r.skippedRecipeMaterials} />
        </div>
      )}
    </div>
  );
}

function Names({ title, names }: { title: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <details>
      <summary className="cursor-pointer">
        {title}: <b>{names.length}</b>
      </summary>
      <p className="mt-1 text-xs text-stone-600">{names.join(", ")}</p>
    </details>
  );
}
