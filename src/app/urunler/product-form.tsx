"use client";
import { useActionState, useMemo, useState } from "react";
import { createProduct, updateProduct, type FormState } from "@/app/actions/catalog";
import { Message, SubmitButton } from "@/components/form-status";

type Cat = { id: number; name: string; types: { id: number; name: string }[] };
type Tag = { id: number; name: string };

export function ProductFields({
  categories,
  tags,
  initial,
}: {
  categories: Cat[];
  tags: Tag[];
  initial?: { name: string; categoryId: number; productTypeId: number | null; tagIds: number[] };
}) {
  const [categoryId, setCategoryId] = useState<number>(initial?.categoryId ?? categories[0]?.id ?? 0);
  const types = categories.find((c) => c.id === categoryId)?.types ?? [];
  return (
    <>
      <label className="md:col-span-2">
        <span className="label">Ürün (yemek) adı</span>
        <input name="name" defaultValue={initial?.name} className="input" required />
      </label>
      <label>
        <span className="label">
          Kategori{" "}
          <a href="/tanimlar" className="link font-normal" target="_blank">
            tanımla
          </a>
        </span>
        <select name="categoryId" value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} className="input">
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">
          Tür (rotasyon için){" "}
          <a href="/tanimlar" className="link font-normal" target="_blank">
            tanımla
          </a>
        </span>
        <select name="productTypeId" defaultValue={initial?.productTypeId ?? ""} key={categoryId} className="input">
          <option value="">—</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="md:col-span-2">
        <span className="label">İçerik etiketleri</span>
        <div className="flex flex-wrap gap-3 text-sm">
          {tags.length === 0 && (
            <span className="text-xs text-stone-500">
              Henüz etiket yok.{" "}
              <a href="/tanimlar" className="link" target="_blank">
                Tanımlar
              </a>{" "}
              sayfasından ekleyebilirsiniz.
            </span>
          )}
          {tags.map((t) => (
            <label key={t.id} className="flex items-center gap-1">
              <input type="checkbox" name="tagIds" value={t.id} defaultChecked={initial?.tagIds.includes(t.id)} /> {t.name}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

export function EditProductForm(props: {
  categories: Cat[];
  tags: Tag[];
  product: { id: number; name: string; categoryId: number; productTypeId: number | null; tagIds: number[]; active: boolean; note: string | null };
}) {
  const [state, action] = useActionState<FormState, FormData>(updateProduct, undefined);
  return (
    <form action={action} className="grid grid-cols-1 gap-3 md:grid-cols-4">
      <input type="hidden" name="id" value={props.product.id} />
      <ProductFields categories={props.categories} tags={props.tags} initial={props.product} />
      <label className="md:col-span-3">
        <span className="label">Not</span>
        <input name="note" defaultValue={props.product.note ?? ""} className="input" />
      </label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={props.product.active} /> Aktif (menüde seçilebilir)
      </label>
      <div className="flex items-center gap-3 md:col-span-4">
        <SubmitButton>Kaydet</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}

export type RecipeOption = { id: number; product: string; library: string; category: string };

export function NewProductForm({
  categories,
  tags,
  libraries,
  recipes,
  defaultSourceId,
  defaultLibraryId,
}: {
  categories: Cat[];
  tags: Tag[];
  libraries: { id: number; label: string }[];
  recipes: RecipeOption[];
  defaultSourceId?: number;
  defaultLibraryId?: number;
}) {
  const [state, action] = useActionState<FormState, FormData>(createProduct, undefined);
  const [mode, setMode] = useState<"kopya" | "bos">(defaultSourceId ? "kopya" : "kopya");
  const [filter, setFilter] = useState("");
  const [sourceId, setSourceId] = useState<number | "">(defaultSourceId ?? "");
  const filtered = useMemo(() => {
    const f = filter.toLocaleUpperCase("tr-TR");
    return recipes.filter((r) => !f || r.product.toLocaleUpperCase("tr-TR").includes(f) || r.library.toLocaleUpperCase("tr-TR").includes(f));
  }, [filter, recipes]);
  const selected = recipes.find((r) => r.id === sourceId);

  return (
    <form action={action} className="space-y-5">
      <div className="card grid grid-cols-1 gap-3 md:grid-cols-4">
        <ProductFields categories={categories} tags={tags} />
      </div>

      <div className="card space-y-3">
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={mode === "kopya"} onChange={() => setMode("kopya")} /> Mevcut bir reçeteden kopyalayarak başla
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={mode === "bos"} onChange={() => setMode("bos")} /> Boş reçeteyle başla
          </label>
        </div>
        {mode === "kopya" && (
          <div>
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Kaynak reçete ara (ürün veya kitap adı)…" className="input mb-2" />
            <select
              name="sourceRecipeId"
              size={10}
              value={sourceId}
              onChange={(e) => setSourceId(Number(e.target.value))}
              className="input font-mono text-xs"
              required
            >
              {filtered.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.product} · {r.library} · {r.category}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-stone-500">
              {selected ? (
                <>
                  Seçilen: <b>{selected.product}</b> ({selected.library}). Malzemeler, miktarlar, porsiyon gramı ve besin değerleri kopyalanır. Kopya
                  bağımsızdır: düzenlemeniz kaynak reçeteyi etkilemez.
                </>
              ) : (
                "Listeden bir reçete seçin."
              )}
            </p>
          </div>
        )}
        <label className="block max-w-sm">
          <span className="label">Yeni reçetenin kaydedileceği kitap</span>
          <select name="libraryId" className="input" defaultValue={defaultLibraryId ?? libraries[0]?.id}>
            {libraries.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Ürünü oluştur ve reçeteyi aç</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}
