"use client";
import { useActionState } from "react";
import { createMaterial, setErpCode, updateMaterial, type FormState } from "@/app/actions/materials";
import { Message, SubmitButton } from "@/components/form-status";

export const UNITS = ["KİLOGRAM", "LİTRE", "ADET", "KASA", "BAĞ", "PAKET", "KOLİ", "GRAM"];

export type MaterialFormValues = {
  id?: number;
  name: string;
  category: string | null;
  unit: string;
  erpCode: string | null;
  purchaseUnit: string | null;
  purchaseFactor: number;
  active: boolean;
};

export function MaterialForm({ initial, categories }: { initial?: MaterialFormValues; categories: string[] }) {
  const [state, action] = useActionState<FormState, FormData>(initial?.id ? updateMaterial : createMaterial, undefined);
  const v = initial ?? { name: "", category: "", unit: "KİLOGRAM", erpCode: "", purchaseUnit: "", purchaseFactor: 1, active: true };
  return (
    <form action={action} className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <label className="md:col-span-2">
        <span className="label">Malzeme adı</span>
        <input name="name" defaultValue={v.name} className="input" required />
      </label>
      <label>
        <span className="label">Kategori</span>
        <input name="category" defaultValue={v.category ?? ""} className="input" list="material-categories" />
        <datalist id="material-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      <label>
        <span className="label">ERP kodu (Logo stok kodu)</span>
        <input name="erpCode" defaultValue={v.erpCode ?? ""} className="input font-mono" placeholder="örn. 150.01.0042" />
      </label>
      <label>
        <span className="label">Reçete birimi</span>
        <select name="unit" defaultValue={v.unit} className="input">
          {[...new Set([v.unit, ...UNITS])].map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className="label">Alış birimi (farklıysa)</span>
          <input name="purchaseUnit" defaultValue={v.purchaseUnit ?? ""} className="input" placeholder="örn. KOLİ" list="units" />
          <datalist id="units">
            {UNITS.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </label>
        <label>
          <span className="label">1 alış birimi = ? reçete birimi</span>
          <input name="purchaseFactor" defaultValue={String(v.purchaseFactor).replace(".", ",")} className="input" inputMode="decimal" />
        </label>
      </div>
      {initial?.id && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={v.active} /> Aktif
        </label>
      )}
      <div className="flex items-center gap-3 md:col-span-3">
        <SubmitButton>{initial?.id ? "Kaydet" : "Malzeme ekle"}</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}

export function ErpCodeCell({ id, value }: { id: number; value: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(setErpCode, undefined);
  return (
    <form action={action} className="flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <input
        name="erpCode"
        defaultValue={value ?? ""}
        className="input w-36 py-1 font-mono text-xs"
        placeholder="kod girin"
        onBlur={(e) => {
          if (e.currentTarget.value !== (value ?? "")) e.currentTarget.form?.requestSubmit();
        }}
      />
      {state?.error ? <span className="text-xs text-red-600" title={state.error}>!</span> : state?.ok ? <span className="text-xs text-brand-700">✓</span> : null}
    </form>
  );
}
