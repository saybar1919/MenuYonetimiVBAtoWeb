"use client";
import { useActionState, useState } from "react";
import { createMenu, saveSlots, updateMenu, type FormState } from "@/app/actions/menus";
import { Message, SubmitButton } from "@/components/form-status";

type Lib = { id: number; label: string };
type Cat = { id: number; name: string };

function MenuFields({ libraries, initial }: { libraries: Lib[]; initial?: { name: string; institution: string | null; meal: string | null; listName: string | null; libraryId: number } }) {
  return (
    <>
      <label>
        <span className="label">Menü adı</span>
        <input name="name" defaultValue={initial?.name} className="input" placeholder="örn. Yükselen Koleji Öğlen" required />
      </label>
      <label>
        <span className="label">Kurum</span>
        <input name="institution" defaultValue={initial?.institution ?? ""} className="input" />
      </label>
      <label>
        <span className="label">Öğün</span>
        <input name="meal" defaultValue={initial?.meal ?? ""} className="input" list="meals" placeholder="ÖĞLEN" />
        <datalist id="meals">
          {["KAHVALTI", "ÖĞLEN", "İKİNDİ", "AKŞAM", "GECE"].map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </label>
      <label>
        <span className="label">Basılı listede görünecek ad</span>
        <input name="listName" defaultValue={initial?.listName ?? ""} className="input" />
      </label>
      <label className="md:col-span-2">
        <span className="label">Reçete kütüphanesi (maliyet ve besin bu kütüphanedeki reçetelerle hesaplanır)</span>
        <select name="libraryId" defaultValue={initial?.libraryId ?? libraries[0]?.id} className="input">
          {libraries.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function NewMenuForm({ libraries, categories }: { libraries: Lib[]; categories: Cat[] }) {
  const [state, action] = useActionState<FormState, FormData>(createMenu, undefined);
  const [preset, setPreset] = useState("tabldot");
  return (
    <form action={action} className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <MenuFields libraries={libraries} />
      <label>
        <span className="label">Çeşit yapısı</span>
        <select name="preset" value={preset} onChange={(e) => setPreset(e.target.value)} className="input">
          <option value="tabldot">Tabldot (Ana, Yardımcı, Çorba, Tatlı, 5. çeşit)</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              Serbest çeşitler – {c.name}
            </option>
          ))}
          <option value="serbest">Serbest çeşitler – tüm ürünler</option>
        </select>
      </label>
      {preset !== "tabldot" && (
        <label>
          <span className="label">Çeşit sayısı</span>
          <input name="slotCount" type="number" min={1} max={15} defaultValue={7} className="input" />
        </label>
      )}
      <div className="flex items-center gap-3 md:col-span-3">
        <SubmitButton>Menü oluştur</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}

export function EditMenuForm({
  libraries,
  menu,
}: {
  libraries: Lib[];
  menu: { id: number; name: string; institution: string | null; meal: string | null; listName: string | null; libraryId: number; active: boolean };
}) {
  const [state, action] = useActionState<FormState, FormData>(updateMenu, undefined);
  return (
    <form action={action} className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <input type="hidden" name="id" value={menu.id} />
      <MenuFields libraries={libraries} initial={menu} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={menu.active} /> Aktif
      </label>
      <div className="flex items-center gap-3 md:col-span-3">
        <SubmitButton>Kaydet</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}

export function SlotsForm({ menuId, slots, categories }: { menuId: number; slots: { id: number; label: string; categoryId: number | null }[]; categories: Cat[] }) {
  const [state, action] = useActionState<FormState, FormData>(saveSlots, undefined);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="menuId" value={menuId} />
      {slots.map((s, i) => (
        <div key={s.id} className="flex items-center gap-2">
          <span className="w-6 text-right text-xs text-stone-400">{i + 1}</span>
          <input type="hidden" name="slotId" value={s.id} />
          <input name="label" defaultValue={s.label} className="input w-56" />
          <select name="categoryId" defaultValue={s.categoryId ?? ""} className="input w-56">
            <option value="">Tüm ürünler</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      ))}
      <div className="flex items-center gap-3 pt-1">
        <SubmitButton>Çeşitleri kaydet</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}
