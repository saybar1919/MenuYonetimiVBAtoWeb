"use client";
import { useActionState } from "react";
import {
  addStandardCategories,
  deleteCategory,
  deleteProductType,
  deleteTag,
  saveCategory,
  saveProductType,
  saveTag,
} from "@/app/actions/definitions";
import type { FormState } from "@/app/actions/catalog";
import { Message, SubmitButton } from "@/components/form-status";

const GROUPS = ["TABLDOT", "KAHVALTI", "KUMANYA", "PASTANE"];

export function StandardCategoriesButton() {
  const [state, action] = useActionState<FormState, FormData>(addStandardCategories, undefined);
  return (
    <form action={action} className="flex items-center gap-3">
      <SubmitButton className="btn btn-primary">Standart kategorileri ekle</SubmitButton>
      <Message state={state} />
    </form>
  );
}

export function CategoryForm({ initial }: { initial?: { id: number; name: string; group: string; sort: number } }) {
  const [state, action] = useActionState<FormState, FormData>(saveCategory, undefined);
  const [delState, delAction] = useActionState<FormState, FormData>(deleteCategory, undefined);
  return (
    <div>
      <form action={action} className="flex flex-wrap items-end gap-2">
        {initial && <input type="hidden" name="id" value={initial.id} />}
        <label className="w-56">
          {!initial && <span className="label">Kategori adı</span>}
          <input name="name" defaultValue={initial?.name} className="input" placeholder="örn. SALATA" required />
        </label>
        <label className="w-36">
          {!initial && <span className="label">Grup</span>}
          <select name="group" defaultValue={initial?.group ?? "TABLDOT"} className="input">
            {GROUPS.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label className="w-20">
          {!initial && <span className="label">Sıra</span>}
          <input name="sort" type="number" defaultValue={initial?.sort ?? ""} className="input" title="Sıra" />
        </label>
        <SubmitButton className="btn btn-sm">{initial ? "Kaydet" : "Ekle"}</SubmitButton>
        <Message state={state} />
      </form>
      {initial && (
        <form action={delAction} className="mt-1 flex items-center gap-2">
          <input type="hidden" name="id" value={initial.id} />
          <SubmitButton className="text-xs text-red-600 hover:underline" pendingText="Siliniyor…">
            Kategoriyi sil
          </SubmitButton>
          <Message state={delState} />
        </form>
      )}
    </div>
  );
}

export function NameForm({
  kind,
  initial,
  categoryId,
  placeholder,
}: {
  kind: "type" | "tag";
  initial?: { id: number; name: string };
  categoryId?: number;
  placeholder?: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(kind === "type" ? saveProductType : saveTag, undefined);
  const [delState, delAction] = useActionState<FormState, FormData>(kind === "type" ? deleteProductType : deleteTag, undefined);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={action} className="flex items-center gap-2">
        {initial && <input type="hidden" name="id" value={initial.id} />}
        {categoryId && <input type="hidden" name="categoryId" value={categoryId} />}
        <input name="name" defaultValue={initial?.name} className="input w-56 py-1 text-sm" placeholder={placeholder} required />
        <SubmitButton className="btn btn-sm">{initial ? "Kaydet" : "Ekle"}</SubmitButton>
      </form>
      {initial && (
        <form action={delAction}>
          <input type="hidden" name="id" value={initial.id} />
          <SubmitButton className="text-xs text-red-600 hover:underline" pendingText="…">
            Sil
          </SubmitButton>
        </form>
      )}
      <Message state={state} />
      <Message state={delState} />
    </div>
  );
}
