"use client";
import { useActionState } from "react";
import { createLibrary, updateLibrary, type FormState } from "@/app/actions/catalog";
import { Message, SubmitButton } from "@/components/form-status";

export function LibraryForm({
  libraries,
  initial,
}: {
  libraries: { id: number; label: string }[];
  initial?: { id: number; name: string; parentId: number | null; note: string | null };
}) {
  const [state, action] = useActionState<FormState, FormData>(initial ? updateLibrary : createLibrary, undefined);
  return (
    <form action={action} className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <label>
        <span className="label">Kütüphane adı</span>
        <input name="name" defaultValue={initial?.name} className="input" placeholder="örn. Yükselen Koleji" required />
      </label>
      <label>
        <span className="label">Üst kütüphane (bulunmayan reçeteler buradan alınır)</span>
        <select name="parentId" defaultValue={initial?.parentId ?? libraries[0]?.id ?? ""} className="input">
          <option value="">— Yok (bağımsız kütüphane)</option>
          {libraries
            .filter((l) => l.id !== initial?.id)
            .map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
        </select>
      </label>
      <label>
        <span className="label">Açıklama</span>
        <input name="note" defaultValue={initial?.note ?? ""} className="input" />
      </label>
      <div className="flex items-center gap-3 md:col-span-3">
        <SubmitButton>{initial ? "Kaydet" : "Kütüphane oluştur"}</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}
