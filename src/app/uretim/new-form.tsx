"use client";
import { useActionState } from "react";
import { createOrder, type FormState } from "@/app/actions/production";
import { Message, SubmitButton } from "@/components/form-status";

export function NewOrderForm({ tomorrow, warehouses }: { tomorrow: string; warehouses: { id: number; name: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(createOrder, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label>
        <span className="label">Üretim günü</span>
        <input type="date" name="date" defaultValue={tomorrow} className="input" required />
      </label>
      <label>
        <span className="label">Malzemenin çekileceği depo</span>
        <select name="warehouseId" className="input w-48">
          <option value="">—</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </label>
      <SubmitButton>Menülerden üretim emri oluştur</SubmitButton>
      {state?.error?.includes("zaten") && (
        <label className="flex items-center gap-1 pb-2 text-xs">
          <input type="checkbox" name="force" value="1" /> Yine de yeni emir aç
        </label>
      )}
      <div className="w-full">
        <Message state={state} />
      </div>
    </form>
  );
}
