"use client";
import { useMemo, useState, useTransition } from "react";
import { saveAllocations, type FormState } from "@/app/actions/production";
import { formatNum, parseNumber } from "@/lib/text";

export type Col = { key: string; productId: number; recipeId: number; name: string; sub: string; portions: number };
export type MRow = {
  materialId: number;
  name: string;
  unit: string;
  actual: number | null;
  manual: boolean;
  cells: Record<string, { planned: number; allocated: number | null }>;
};

const fmt = (n: number) => String(Number(n.toFixed(3))).replace(".", ",");
const EPS = 0.0005;

/** Başlangıç değerleri: elle dağıtılmışsa girilen, değilse orantılı (fiili yoksa planlanan) */
function initialInputs(r: MRow, cols: Col[]): Record<string, string> {
  const out: Record<string, string> = {};
  const plannedSum = cols.reduce((s, c) => s + (r.cells[c.key]?.planned ?? 0), 0);
  for (const c of cols) {
    const cell = r.cells[c.key];
    if (r.manual) out[c.key] = cell?.allocated != null ? fmt(cell.allocated) : "";
    else if (!cell || !cell.planned) out[c.key] = "";
    else if (r.actual === null || plannedSum === 0) out[c.key] = fmt(cell.planned);
    else out[c.key] = fmt((cell.planned / plannedSum) * r.actual);
  }
  return out;
}

export function AllocationMatrix({ orderId, cols, rows, editable }: { orderId: number; cols: Col[]; rows: MRow[]; editable: boolean }) {
  const [inputs, setInputs] = useState<Record<number, Record<string, string>>>(() =>
    Object.fromEntries(rows.map((r) => [r.materialId, initialInputs(r, cols)])),
  );
  const [manual, setManual] = useState<Record<number, boolean>>(() => Object.fromEntries(rows.map((r) => [r.materialId, r.manual])));
  const [onlyDiff, setOnlyDiff] = useState(true);
  const [allCols, setAllCols] = useState(false);
  const [state, setState] = useState<FormState>();
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();

  const sumOf = (id: number) => cols.reduce((s, c) => s + (parseNumber(inputs[id]?.[c.key] ?? "") ?? 0), 0);
  const plannedSum = (r: MRow) => cols.reduce((s, c) => s + (r.cells[c.key]?.planned ?? 0), 0);
  const isDiffRow = (r: MRow) => r.actual !== null && Math.abs(r.actual - plannedSum(r)) > EPS;

  const visibleRows = rows.filter((r) => !onlyDiff || isDiffRow(r) || manual[r.materialId]);
  const visibleCols = useMemo(
    () => (allCols ? cols : cols.filter((c) => visibleRows.some((r) => (r.cells[c.key]?.planned ?? 0) > 0 || (parseNumber(inputs[r.materialId]?.[c.key] ?? "") ?? 0) > 0))),
    [allCols, cols, visibleRows, inputs],
  );

  const setCell = (id: number, key: string, v: string) => {
    setInputs((s) => ({ ...s, [id]: { ...s[id], [key]: v } }));
    setManual((m) => ({ ...m, [id]: true }));
    setDirty(true);
  };
  const proportional = (r: MRow) => {
    const ps = plannedSum(r);
    if (r.actual === null || ps === 0) return;
    const next: Record<string, string> = {};
    for (const c of cols) {
      const p = r.cells[c.key]?.planned ?? 0;
      next[c.key] = p ? fmt((p / ps) * r.actual) : "";
    }
    setInputs((s) => ({ ...s, [r.materialId]: next }));
    setManual((m) => ({ ...m, [r.materialId]: false }));
    setDirty(true);
  };
  /** Kalan farkı tek bir yemeğe ekler */
  const putRest = (r: MRow, key: string) => {
    const rest = (r.actual ?? 0) - sumOf(r.materialId);
    const cur = parseNumber(inputs[r.materialId]?.[key] ?? "") ?? 0;
    setCell(r.materialId, key, fmt(Math.max(0, cur + rest)));
  };

  const unbalanced = rows.filter((r) => manual[r.materialId] && r.actual !== null && Math.abs(r.actual - sumOf(r.materialId)) > EPS).length;

  const save = () =>
    start(async () => {
      const res = await saveAllocations({
        orderId,
        rows: rows.map((r) => ({
          materialId: r.materialId,
          manual: !!manual[r.materialId],
          cells: cols.map((c) => ({ productId: c.productId, recipeId: c.recipeId, qty: inputs[r.materialId]?.[c.key] ?? "" })),
        })),
      });
      setState(res);
      if (!res?.error) setDirty(false);
    });

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> Yalnız farklı çıkan malzemeler
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={allCols} onChange={(e) => setAllCols(e.target.checked)} /> Tüm yemek sütunlarını göster
        </label>
        {editable && (
          <button type="button" className="btn btn-sm" onClick={() => rows.forEach((r) => proportional(r))}>
            Tümünü orantılı dağıt
          </button>
        )}
        <span className="text-xs text-stone-500">
          Hücredeki gri sayı reçeteden gelen miktar; kutuya o yemeğe giden gerçek miktarı yazın. Gri sayıya tıklarsanız satırda kalan fark o yemeğe eklenir.
        </span>
      </div>
      <div className="card max-h-[70vh] overflow-auto p-0">
        <table className="table">
          <thead className="sticky top-0 z-20">
            <tr>
              <th className="sticky left-0 z-30 min-w-44 bg-stone-100">Malzeme</th>
              {visibleCols.map((c) => (
                <th key={c.key} className="min-w-28 align-bottom text-xs" title={c.sub}>
                  <div className="font-semibold text-stone-800">{c.name}</div>
                  <div className="font-normal text-stone-500">{formatNum(c.portions, 0)} porsiyon</div>
                </th>
              ))}
              <th className="sticky right-48 z-30 w-24 bg-stone-100 text-right">Reçeteler toplamı</th>
              <th className="sticky right-24 z-30 w-24 bg-stone-100 text-right">Reel alınan</th>
              <th className="sticky right-0 z-30 w-24 bg-stone-100 text-right">Fark</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={visibleCols.length + 4} className="text-center text-stone-500">
                  Reçeteden farklı çıkan malzeme yok. Tümünü görmek için üstteki kutucuğu kaldırın.
                </td>
              </tr>
            )}
            {visibleRows.map((r) => {
              const sum = sumOf(r.materialId);
              const diff = r.actual === null ? null : r.actual - sum;
              const bad = diff !== null && Math.abs(diff) > EPS;
              return (
                <tr key={r.materialId} className={bad ? "bg-amber-50" : ""}>
                  <td className={`sticky left-0 z-10 ${bad ? "bg-amber-50" : "bg-white"}`}>
                    <div className="font-medium">{r.name}</div>
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      {r.unit}
                      {plannedSum(r) === 0 && <span className="text-amber-700">reçete dışı</span>}
                      {editable && plannedSum(r) > 0 && (
                        <button type="button" className="link" onClick={() => proportional(r)} title="Reel miktarı reçete paylarına göre dağıt">
                          orantılı
                        </button>
                      )}
                    </div>
                  </td>
                  {visibleCols.map((c) => {
                    const planned = r.cells[c.key]?.planned ?? 0;
                    return (
                      <td key={c.key} className="align-top">
                        <div
                          className={`text-[11px] ${editable && r.actual !== null ? "cursor-pointer hover:text-brand-700" : ""} text-stone-400`}
                          onClick={() => editable && r.actual !== null && putRest(r, c.key)}
                          title={editable ? "Kalan farkı bu yemeğe ekle" : undefined}
                        >
                          {planned ? formatNum(planned, 3) : "·"}
                        </div>
                        {editable ? (
                          <input
                            className="input w-24 py-0.5 text-right text-xs tabular-nums"
                            inputMode="decimal"
                            value={inputs[r.materialId]?.[c.key] ?? ""}
                            onChange={(e) => setCell(r.materialId, c.key, e.target.value)}
                          />
                        ) : (
                          <div className="text-right text-xs tabular-nums">{inputs[r.materialId]?.[c.key] || ""}</div>
                        )}
                      </td>
                    );
                  })}
                  <td className={`sticky right-48 z-10 text-right tabular-nums ${bad ? "bg-amber-50" : "bg-white"}`}>{formatNum(sum, 3)}</td>
                  <td className={`sticky right-24 z-10 text-right font-medium tabular-nums ${bad ? "bg-amber-50" : "bg-white"}`}>
                    {r.actual === null ? "–" : formatNum(r.actual, 3)}
                  </td>
                  <td className={`sticky right-0 z-10 text-right font-semibold tabular-nums ${bad ? "bg-amber-50 text-red-700" : "bg-white text-brand-700"}`}>
                    {diff === null ? "" : bad ? (diff > 0 ? "+" : "") + formatNum(diff, 3) : "0"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {editable && (
        <div className="sticky bottom-0 mt-3 flex flex-wrap items-center gap-3 border-t border-stone-200 bg-stone-50/95 py-3">
          <button className="btn btn-primary" onClick={save} disabled={pending}>
            {pending ? "Kaydediliyor…" : "Dağıtımı kaydet"}
          </button>
          {unbalanced > 0 ? (
            <span className="text-sm text-amber-700">{unbalanced} malzemede fark sıfırlanmadı.</span>
          ) : (
            <span className="text-sm text-brand-700">Tüm farklar dağıtıldı.</span>
          )}
          {dirty && <span className="text-sm text-amber-700">Kaydedilmemiş değişiklik var.</span>}
          {!dirty && state?.ok && <span className="text-sm text-brand-700">{state.ok}</span>}
          {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        </div>
      )}
    </div>
  );
}
