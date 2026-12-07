"use client";
import { useActionState } from "react";
import { copyRecipeToLibrary, type FormState } from "@/app/actions/catalog";
import { Message, SubmitButton } from "@/components/form-status";

export function CopyToLibraryForm({ recipeId, libraries }: { recipeId: number; libraries: { id: number; label: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(copyRecipeToLibrary, undefined);
  if (libraries.length === 0) return <p className="text-xs text-stone-500">Bu ürünün tüm kütüphanelerde kendi reçetesi var.</p>;
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="recipeId" value={recipeId} />
      <label>
        <span className="label">Hedef kütüphane</span>
        <select name="libraryId" className="input w-56">
          {libraries.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <SubmitButton className="btn">Kopyala</SubmitButton>
      <Message state={state} />
    </form>
  );
}
