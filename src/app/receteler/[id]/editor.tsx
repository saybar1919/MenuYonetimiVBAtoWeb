"use client";
import { useMemo, useState, useTransition } from "react";
import { saveRecipe, type FormState } from "@/app/actions/catalog";
import { formatNum, formatTL, parseNumber } from "@/lib/text";

export type MaterialOption = { id: number; name: string; unit: string; price: number | null; priceDate: string | null };

type Line = { key: number; materialId: number; quantity: string };

const toStr = (n: number | null) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

export function RecipeEditor({
  recipe,
  materials,
}: {
  recipe: {
    id: number;
    portionGram: number | null;
    energy: number | null;
    protein: number | null;
    fat: number | null;
    carb: number | null;
    note: string | null;
    lines: { materialId: number; quantity: number }[];
  };
  materials: MaterialOption[];
}) {
  const matById = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const matByName = useMemo(() => new Map(materials.map((m) => [m.name.toLocaleUpperCase("tr-TR"), m])), [materials]);
  let nextKey = 0;
  const [lines, setLines] = useState<Line[]>(() => recipe.lines.map((l) => ({ key: nextKey++, materialId: l.materialId, quantity: toStr(l.quantity) })));
  const [keySeq, setKeySeq] = useState(recipe.lines.length + 1);
  const [fields, setFields] = useState({
    portionGram: toStr(recipe.portionGram),
    energy: toStr(recipe.energy),
    protein: toStr(recipe.protein),
    fat: toStr(recipe.fat),
    carb: toStr(recipe.carb),
    note: recipe.note ?? "",
  });
  const [newMat, setNewMat] = useState("");
  const [state, setState] = useState<FormState>();
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();

  const rows = lines.map((l) => {
    const m = matById.get(l.materialId);
    const q = parseNumber(l.quantity) ?? 0;
    return { ...l, m, q, cost: m?.price != null ? q * m.price : null };
  });
  const total = rows.reduce((s, r) => s + (r.cost ?? 0), 0);
  const missing = rows.filter((r) => r.cost === null).length;
  const pg = parseNumber(fields.portionGram) ?? 0;
  const per = (v: string) => ((parseNumber(v) ?? 0) * pg) / 100;

  const addMaterial = () => {
    const m = matByName.get(newMat.trim().toLocaleUpperCase("tr-TR"));
    if (!m) return;
    setLines([...lines, { key: keySeq, materialId: m.id, quantity: "" }]);
    setKeySeq(keySeq + 1);
    setNewMat("");
    setDirty(true);
  };
  const update = (key: number, patch: Partial<Line>) => {
    setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    setDirty(true);
  };
  const setField = (k: keyof typeof fields, v: string) => {
    setFields({ ...fields, [k]: v });
    setDirty(true);
  };
  const save = () =>
    start(async () => {
      const res = await saveRecipe({ id: recipe.id, ...fields, lines: lines.map((l) => ({ materialId: l.materialId, quantity: l.quantity })) });
      setState(res);
      if (!res?.error) setDirty(false);
    });

  return (
    <div className="space-y-5">
      <div className="card grid grid-cols-2 gap-3 md:grid-cols-6">
        <Num label="Porsiyon (g)" value={fields.portionGram} onChange={(v) => setField("portionGram", v)} />
        <Num label="Enerji (kcal/100 g)" value={fields.energy} onChange={(v) => setField("energy", v)} />
        <Num label="Protein (g/100 g)" value={fields.protein} onChange={(v) => setField("protein", v)} />
        <Num label="Yağ (g/100 g)" value={fields.fat} onChange={(v) => setField("fat", v)} />
        <Num label="Karbonhidrat (g/100 g)" value={fields.carb} onChange={(v) => setField("carb", v)} />
        <div className="text-xs text-stone-600">
          <span className="label">1 porsiyonda</span>
          {formatNum(per(fields.energy), 0)} kcal · P {formatNum(per(fields.protein), 1)} · Y {formatNum(per(fields.fat), 1)} · K{" "}
          {formatNum(per(fields.carb), 1)}
        </div>
        <label className="col-span-2 md:col-span-6">
          <span className="label">Not (hazırlanış, özel durum)</span>
          <input className="input" value={fields.note} onChange={(e) => setField("note", e.target.value)} />
        </label>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th className="w-8">#</th>
              <th>Malzeme</th>
              <th className="w-40 text-right">Porsiyon başı miktar</th>
              <th>Birim</th>
              <th className="text-right">Birim fiyat</th>
              <th className="text-right">Maliyet</th>
              <th className="w-16"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key}>
                <td className="text-stone-400">{i + 1}</td>
                <td>{r.m?.name ?? "?"}</td>
                <td>
                  <input
                    className="input py-1 text-right tabular-nums"
                    value={r.quantity}
                    inputMode="decimal"
                    onChange={(e) => update(r.key, { quantity: e.target.value })}
                    placeholder="0,000"
                  />
                </td>
                <td className="text-stone-600">{r.m?.unit}</td>
                <td className="text-right tabular-nums text-stone-600" title={r.m?.priceDate ? `Fiyat tarihi: ${r.m.priceDate}` : undefined}>
                  {r.m?.price != null ? formatTL(r.m.price, 4) : <span className="badge badge-warn">fiyat yok</span>}
                </td>
                <td className="text-right tabular-nums">{r.cost != null ? formatTL(r.cost, 4) : "–"}</td>
                <td className="text-right">
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => {
                      setLines(lines.filter((l) => l.key !== r.key));
                      setDirty(true);
                    }}
                  >
                    Sil
                  </button>
                </td>
              </tr>
            ))}
            <tr className="bg-stone-50">
              <td></td>
              <td colSpan={2}>
                <div className="flex gap-2">
                  <input
                    className="input py-1"
                    list="all-materials"
                    value={newMat}
                    onChange={(e) => setNewMat(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addMaterial();
                      }
                    }}
                    placeholder="Malzeme ekle: adını yazıp seçin…"
                  />
                  <datalist id="all-materials">
                    {materials.map((m) => (
                      <option key={m.id} value={m.name} />
                    ))}
                  </datalist>
                  <button type="button" className="btn btn-sm" onClick={addMaterial}>
                    Ekle
                  </button>
                </div>
              </td>
              <td colSpan={2} className="text-right font-semibold">
                Porsiyon maliyeti (bugünkü fiyatlarla)
              </td>
              <td className="text-right font-semibold tabular-nums">{formatTL(total)}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
      {missing > 0 && <p className="text-sm text-amber-700">{missing} malzemenin fiyatı yok; maliyete katılmadı.</p>}

      <div className="sticky bottom-0 flex items-center gap-3 border-t border-stone-200 bg-stone-50/95 py-3">
        <button className="btn btn-primary" onClick={save} disabled={pending || !dirty}>
          {pending ? "Kaydediliyor…" : "Reçeteyi kaydet"}
        </button>
        {dirty && <span className="text-sm text-amber-700">Kaydedilmemiş değişiklik var.</span>}
        {!dirty && state?.ok && <span className="text-sm text-brand-700">{state.ok}</span>}
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label>
      <span className="label">{label}</span>
      <input className="input text-right tabular-nums" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
