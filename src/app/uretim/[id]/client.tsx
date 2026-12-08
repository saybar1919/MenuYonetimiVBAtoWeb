"use client";
import { useMemo, useState, useTransition } from "react";
import { saveConsumption, setItemPortions, setMenuPortions, type FormState } from "@/app/actions/production";
import { formatNum, formatTL, parseNumber } from "@/lib/text";

type MenuBlock = {
  menuId: number;
  name: string;
  library: string;
  estimated: number;
  items: { id: number; slotLabel: string; product: string; portions: number; noRecipe: boolean }[];
};

export function PortionsEditor({ orderId, menus, editable }: { orderId: number; menus: MenuBlock[]; editable: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<void>) =>
    start(async () => {
      try {
        setError(null);
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Kaydedilemedi");
      }
    });
  const num = (v: string) => Math.max(0, Math.round(Number(v.replace(/\./g, "").replace(",", ".")) || 0));

  return (
    <div className="space-y-3">
      {editable && (
        <p className="text-xs text-stone-500">
          {pending ? "Kaydediliyor…" : "Menünün gerçek üretim sayısını yazın; tüm yemeklerine uygulanır. Bir yemek farklı sayıda üretilecekse satırından değiştirin."}
          {error && <span className="ml-2 text-red-600">{error}</span>}
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {menus.map((m) => {
          const same = m.items.every((i) => i.portions === m.items[0]?.portions);
          return (
            <div key={m.menuId} className="card p-0">
              <div className="flex flex-wrap items-end justify-between gap-2 border-b border-stone-100 px-3 py-2">
                <div>
                  <div className="font-semibold">{m.name}</div>
                  <div className="text-xs text-stone-500">
                    Reçete kitabı: {m.library} · Menüdeki tahmini sayı: {formatNum(m.estimated, 0)}
                  </div>
                </div>
                <label className="text-right">
                  <span className="label">Gerçek üretim sayısı</span>
                  {editable ? (
                    <input
                      key={`${m.menuId}-${m.items[0]?.portions}`}
                      className="input w-28 py-1 text-right font-semibold tabular-nums"
                      inputMode="numeric"
                      defaultValue={same ? m.items[0]?.portions : ""}
                      placeholder={same ? "" : "karışık"}
                      onBlur={(e) => {
                        if (e.currentTarget.value.trim() === "") return;
                        const n = num(e.currentTarget.value);
                        if (same && n === m.items[0]?.portions) return;
                        run(() => setMenuPortions({ orderId, menuId: m.menuId, portions: n }));
                      }}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    />
                  ) : (
                    <div className="text-lg font-semibold tabular-nums">{same ? formatNum(m.items[0]?.portions, 0) : "karışık"}</div>
                  )}
                </label>
              </div>
              <table className="table">
                <tbody>
                  {m.items.map((i) => (
                    <tr key={i.id}>
                      <td className="w-36 text-xs text-stone-500">{i.slotLabel}</td>
                      <td>
                        {i.product}
                        {i.noRecipe && <span className="badge badge-err ml-2">reçete yok</span>}
                      </td>
                      <td className="w-28 text-right">
                        {editable ? (
                          <input
                            key={`${i.id}-${i.portions}`}
                            className="input py-0.5 text-right text-xs tabular-nums"
                            inputMode="numeric"
                            defaultValue={i.portions}
                            onBlur={(e) => {
                              const n = num(e.currentTarget.value);
                              if (n !== i.portions) run(() => setItemPortions({ orderId, itemId: i.id, portions: n }));
                            }}
                            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                          />
                        ) : (
                          <span className="tabular-nums">{formatNum(i.portions, 0)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type CLine = {
  materialId: number;
  code?: string | null;
  name: string;
  category: string | null;
  unit: string;
  planned: number;
  actual: number | null;
  price: number | null;
};

const toStr = (n: number | null) => (n === null ? "" : String(Number(n.toFixed(4))).replace(".", ","));

export function ConsumptionEditor({
  orderId,
  lines: initial,
  materials,
  people,
  editable,
}: {
  orderId: number;
  lines: CLine[];
  materials: { id: number; name: string; unit: string; category: string | null }[];
  people: number;
  editable: boolean;
}) {
  const [lines, setLines] = useState(initial.map((l) => ({ ...l, input: toStr(l.actual) })));
  const [newMat, setNewMat] = useState("");
  const [state, setState] = useState<FormState>();
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();
  const byName = useMemo(() => new Map(materials.map((m) => [m.name.toLocaleUpperCase("tr-TR"), m])), [materials]);

  const rows = lines.map((l) => {
    const a = l.input.trim() === "" ? null : parseNumber(l.input);
    return { ...l, a, diff: a === null ? null : a - l.planned };
  });
  const planned = rows.reduce((s, r) => s + r.planned * (r.price ?? 0), 0);
  const actual = rows.reduce((s, r) => s + (r.a ?? 0) * (r.price ?? 0), 0);
  const empty = rows.filter((r) => r.a === null).length;

  const set = (id: number, input: string) => {
    setLines(lines.map((l) => (l.materialId === id ? { ...l, input } : l)));
    setDirty(true);
  };
  const add = () => {
    const m = byName.get(newMat.trim().toLocaleUpperCase("tr-TR"));
    if (!m || lines.some((l) => l.materialId === m.id)) return;
    setLines([...lines, { materialId: m.id, name: m.name, category: m.category, unit: m.unit, planned: 0, actual: null, price: null, input: "" }]);
    setNewMat("");
    setDirty(true);
  };
  const save = (close: boolean) =>
    start(async () => {
      const res = await saveConsumption({ orderId, close, lines: lines.map((l) => ({ materialId: l.materialId, actual: l.input })) });
      setState(res);
      if (!res?.error) setDirty(false);
    });

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Box label="Planlanan maliyet (reçeteden)" value={formatTL(planned)} hint={people ? `kişi başı ${formatTL(planned / people)}` : undefined} />
        <Box label="Fiili maliyet (depo çıkışı)" value={formatTL(actual)} hint={people ? `kişi başı ${formatTL(actual / people)}` : undefined} />
        <Box
          label="Fark"
          value={<span className={actual - planned > 0 ? "text-red-700" : "text-brand-700"}>{formatTL(actual - planned)}</span>}
          hint={planned ? `%${formatNum(((actual - planned) / planned) * 100, 1)}` : undefined}
        />
        <Box label="Fiili miktarı girilmemiş" value={empty} hint="kesinleştirmek için hepsi dolu olmalı" />
      </div>
      {editable && (
        <div className="mb-2 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setLines(lines.map((l) => (l.input.trim() === "" ? { ...l, input: toStr(l.planned) } : l)));
              setDirty(true);
            }}
          >
            Boş olanlara planlanan miktarı yaz
          </button>
          <span className="self-center text-xs text-stone-500">Sonra yalnız farklı çıkan kalemleri düzeltin.</span>
        </div>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Malzeme</th>
              <th>Birim</th>
              <th className="text-right">Planlanan</th>
              <th className="w-36 text-right">Fiili çıkış</th>
              <th className="text-right">Fark</th>
              <th className="text-right">Birim fiyat</th>
              <th className="text-right">Fiili maliyet</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.materialId} className={r.planned === 0 ? "bg-amber-50" : ""}>
                <td>
                  {r.code && <span className="mr-1 font-mono text-xs text-stone-500">{r.code}</span>}
                  {r.name}
                  {r.planned === 0 && <span className="ml-2 text-xs text-amber-700">(listede yoktu)</span>}
                </td>
                <td className="text-stone-600">{r.unit}</td>
                <td className="text-right tabular-nums">{formatNum(r.planned, 3)}</td>
                <td>
                  {editable ? (
                    <input
                      className={`input py-1 text-right tabular-nums ${r.a === null ? "border-amber-300" : ""}`}
                      inputMode="decimal"
                      value={r.input}
                      onChange={(e) => set(r.materialId, e.target.value)}
                      placeholder="—"
                    />
                  ) : (
                    <div className="text-right tabular-nums">{formatNum(r.a, 3)}</div>
                  )}
                </td>
                <td className={`text-right tabular-nums ${r.diff && r.diff > 0 ? "text-red-700" : r.diff && r.diff < 0 ? "text-brand-700" : "text-stone-400"}`}>
                  {r.diff === null ? "" : (r.diff > 0 ? "+" : "") + formatNum(r.diff, 3)}
                </td>
                <td className="text-right tabular-nums text-stone-600">{r.price != null ? formatTL(r.price, 4) : r.planned === 0 ? "kayıtta" : "fiyat yok"}</td>
                <td className="text-right tabular-nums">{r.a !== null && r.price != null ? formatTL(r.a * r.price) : ""}</td>
              </tr>
            ))}
            {editable && (
              <tr className="bg-stone-50">
                <td colSpan={7}>
                  <div className="flex max-w-xl gap-2">
                    <input
                      className="input py-1"
                      list="consumption-materials"
                      value={newMat}
                      onChange={(e) => setNewMat(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          add();
                        }
                      }}
                      placeholder="Listede olmayan bir malzeme çıktıysa adını yazıp ekleyin…"
                    />
                    <datalist id="consumption-materials">
                      {materials.map((m) => (
                        <option key={m.id} value={m.name} />
                      ))}
                    </datalist>
                    <button type="button" className="btn btn-sm" onClick={add}>
                      Ekle
                    </button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editable && (
        <div className="sticky bottom-0 mt-3 flex flex-wrap items-center gap-3 border-t border-stone-200 bg-stone-50/95 py-3">
          <button className="btn" onClick={() => save(false)} disabled={pending}>
            Kaydet
          </button>
          <button className="btn btn-primary" onClick={() => save(true)} disabled={pending}>
            Kaydet ve maliyeti kesinleştir
          </button>
          {pending && <span className="text-sm text-stone-500">Kaydediliyor…</span>}
          {dirty && !pending && <span className="text-sm text-amber-700">Kaydedilmemiş değişiklik var.</span>}
          {!dirty && state?.ok && <span className="text-sm text-brand-700">{state.ok}</span>}
          {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        </div>
      )}
    </div>
  );
}

function Box({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card">
      <div className="text-xs font-medium text-stone-500">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
      {hint && <div className="text-xs text-stone-500">{hint}</div>}
    </div>
  );
}
