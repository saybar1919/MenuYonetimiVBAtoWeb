"use client";
import { useActionState, useMemo, useState } from "react";
import { addProductToLibrary, createLibrary, deleteLibrary, importLibraryRecipes, updateLibrary, type FormState } from "@/app/actions/catalog";
import { Message, SubmitButton } from "@/components/form-status";

export function LibraryForm({
  libraries,
  initial,
}: {
  libraries: { id: number; name: string; label: string; count?: number }[];
  initial?: { id: number; name: string; parentId: number | null; note: string | null };
}) {
  const [state, action] = useActionState<FormState, FormData>(initial ? updateLibrary : createLibrary, undefined);
  const others = libraries.filter((l) => l.id !== initial?.id);
  return (
    <form action={action} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <label>
        <span className="label">Kitap adı</span>
        <input name="name" defaultValue={initial?.name} className="input" placeholder="örn. DSİ İhale eki" required />
      </label>
      <label>
        <span className="label">Açıklama</span>
        <input name="note" defaultValue={initial?.note ?? ""} className="input" placeholder="örn. 2024 sözleşmesi reçeteleri" />
      </label>
      {!initial && (
        <label>
          <span className="label">Başlangıç içeriği</span>
          <select name="copyFromId" defaultValue="" className="input">
            <option value="">Boş kitap (yemekleri sonra tek tek eklerim)</option>
            {others.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} kitabının tüm reçetelerini kopyala{l.count !== undefined ? ` (${l.count})` : ""}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-stone-500">Kopyalar bağımsızdır: bu kitapta yaptığınız değişiklik kaynak kitabı etkilemez.</span>
        </label>
      )}
      <details className="md:col-span-2" open={!!initial?.parentId}>
        <summary className="cursor-pointer text-xs text-stone-500">Gelişmiş: üst kitaba bağla (isteğe bağlı)</summary>
        <label className="mt-2 block max-w-md">
          <span className="label">Üst kitap (bu kitapta reçetesi olmayan yemekler oradan alınır)</span>
          <select name="parentId" defaultValue={initial?.parentId ?? ""} className="input">
            <option value="">— Yok (bağımsız kitap, önerilen)</option>
            {others.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </details>
      <div className="flex items-center gap-3 md:col-span-2">
        <SubmitButton>{initial ? "Kaydet" : "Kitabı oluştur"}</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}

type ProductOpt = { id: number; name: string; category: string; recipes: { id: number; library: string }[] };

/** Kitap sayfasından var olan bir yemeği bu kitaba ekler. */
export function AddProductForm({ libraryId, products }: { libraryId: number; products: ProductOpt[] }) {
  const [state, action] = useActionState<FormState, FormData>(addProductToLibrary, undefined);
  const [filter, setFilter] = useState("");
  const [productId, setProductId] = useState<number | "">("");
  const filtered = useMemo(() => {
    const f = filter.toLocaleUpperCase("tr-TR");
    return products.filter((p) => !f || p.name.toLocaleUpperCase("tr-TR").includes(f));
  }, [filter, products]);
  const selected = products.find((p) => p.id === productId);
  return (
    <form action={action} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <input type="hidden" name="libraryId" value={libraryId} />
      <div>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Yemek ara…" className="input mb-2" />
        <select name="productId" size={8} value={productId} onChange={(e) => setProductId(Number(e.target.value))} className="input text-sm" required>
          {filtered.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.category}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-3">
        <label className="block">
          <span className="label">Reçete nereden gelsin?</span>
          <select name="sourceRecipeId" key={productId} defaultValue={selected?.recipes[0]?.id ?? ""} className="input" disabled={!selected}>
            {selected?.recipes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.library} kitabındaki reçeteyi kopyala
              </option>
            ))}
            <option value="">Boş reçeteyle başla</option>
          </select>
        </label>
        <p className="text-xs text-stone-500">
          {selected
            ? "Eklenen reçete bu kitaba ait bir kopyadır; açılan sayfada miktarları bu sözleşmeye göre düzeltin."
            : "Soldan bir yemek seçin."}
        </p>
        <div className="flex items-center gap-3">
          <SubmitButton>Kitaba ekle ve reçeteyi aç</SubmitButton>
          <Message state={state} />
        </div>
      </div>
    </form>
  );
}

/** Başka bir kitabın tüm reçetelerini bu kitaba kopyalar. */
export function ImportLibraryForm({ libraryId, libraries }: { libraryId: number; libraries: { id: number; name: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(importLibraryRecipes, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="libraryId" value={libraryId} />
      <label>
        <span className="label">Kaynak kitap</span>
        <select name="sourceId" className="input" required>
          {libraries.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <SubmitButton className="btn">Eksik reçeteleri kopyala</SubmitButton>
      <Message state={state} />
    </form>
  );
}

/** Kitabı silme: kullanan menü yoksa, onay kutusuyla. */
export function DeleteLibraryForm({ id, recipeCount, blocked }: { id: number; recipeCount: number; blocked: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(deleteLibrary, undefined);
  if (blocked) return <p className="text-xs text-stone-500">Bu kitap silinemez: {blocked}</p>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="id" value={id} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirm" /> Bu kitabı ve içindeki {recipeCount} reçeteyi kalıcı olarak silmek istiyorum
      </label>
      <SubmitButton className="btn btn-sm text-red-700" pendingText="Siliniyor…">
        Kitabı sil
      </SubmitButton>
      <Message state={state} />
    </form>
  );
}
