"use client";
import { useOptimistic, useState, useTransition } from "react";
import { fillCounts, setDayCount, setDayItem } from "@/app/actions/menus";
import type { PlanDay } from "@/lib/plan";
import { GUNLER, formatNum, formatTL } from "@/lib/text";

type Change = { type: "item"; date: string; slotId: number; productId: number | null } | { type: "count"; date: string; count: number };

export function PlanGrid({
  menuId,
  slots,
  days,
  optionsBySlot,
  names,
}: {
  menuId: number;
  slots: { id: number; label: string }[];
  days: PlanDay[];
  optionsBySlot: Record<number, { id: number; name: string }[]>;
  names: Record<number, string>;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [optimistic, apply] = useOptimistic(days, (state: PlanDay[], ch: Change) =>
    state.map((d) => {
      if (d.date !== ch.date) return d;
      if (ch.type === "count") return { ...d, count: ch.count };
      const cells = { ...d.cells };
      if (ch.productId) cells[ch.slotId] = { productId: ch.productId, cost: null, missing: [], noRecipe: false, inheritedFrom: null, energy: 0 };
      else delete cells[ch.slotId];
      return { ...d, cells };
    }),
  );

  const run = (ch: Change, fn: () => Promise<void>) =>
    start(async () => {
      apply(ch);
      try {
        setError(null);
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Kaydedilemedi");
      }
    });

  const [fill, setFill] = useState("");

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-stone-600">Tahmini üretim sayısını toplu doldur:</span>
        <input className="input w-24 py-1" inputMode="numeric" value={fill} onChange={(e) => setFill(e.target.value)} placeholder="örn. 250" />
        <button
          className="btn btn-sm"
          disabled={!fill}
          onClick={() =>
            start(async () => {
              const weekdays = optimistic.filter((d) => {
                const w = new Date(d.date + "T00:00:00Z").getUTCDay();
                return w !== 0 && w !== 6;
              });
              await fillCounts({ menuId, dates: weekdays.map((d) => d.date), count: Number(fill), onlyEmpty: true });
            })
          }
        >
          Hafta içi boş günlere yaz
        </button>
        <span className="ml-auto text-xs text-stone-500">{pending ? "Kaydediliyor…" : "Değişiklikler otomatik kaydedilir."}</span>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table min-w-max">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="w-28">Tarih</th>
              <th className="w-24 text-right">Tahmini üretim</th>
              {slots.map((s) => (
                <th key={s.id} className="min-w-52">
                  {s.label}
                </th>
              ))}
              <th className="text-right">Porsiyon maliyeti</th>
              <th className="text-right">Günlük maliyet</th>
              <th className="text-right">Enerji (kcal)</th>
            </tr>
          </thead>
          <tbody>
            {optimistic.map((d) => {
              const date = new Date(d.date + "T00:00:00Z");
              const wd = date.getUTCDay();
              const weekend = wd === 0 || wd === 6;
              const hasItems = Object.keys(d.cells).length > 0;
              return (
                <tr key={d.date} className={weekend ? "bg-stone-50" : ""}>
                  <td className="whitespace-nowrap">
                    <div className="font-medium tabular-nums">{d.date.slice(8, 10) + "." + d.date.slice(5, 7)}</div>
                    <div className="text-xs text-stone-500">{GUNLER[wd]}</div>
                  </td>
                  <td>
                    <input
                      key={`${d.date}-${d.count}`}
                      className={`input py-1 text-right tabular-nums ${hasItems && d.count === 0 ? "border-amber-400" : ""}`}
                      inputMode="numeric"
                      defaultValue={d.count || ""}
                      placeholder="0"
                      onBlur={(e) => {
                        const v = Math.max(0, Math.round(Number(e.currentTarget.value.replace(",", ".")) || 0));
                        if (v !== d.count) run({ type: "count", date: d.date, count: v }, () => setDayCount({ menuId, date: d.date, count: v }));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                    />
                  </td>
                  {slots.map((s) => {
                    const c = d.cells[s.id];
                    const opts = optionsBySlot[s.id] ?? [];
                    const known = !c || opts.some((o) => o.id === c.productId);
                    const warn = c && (c.noRecipe || c.missing.length > 0);
                    return (
                      <td key={s.id} className="align-top">
                        <select
                          className={`input py-1 text-xs ${warn ? "border-amber-400" : ""}`}
                          value={c?.productId ?? ""}
                          onChange={(e) => {
                            const pid = Number(e.target.value) || null;
                            run({ type: "item", date: d.date, slotId: s.id, productId: pid }, () =>
                              setDayItem({ menuId, date: d.date, slotId: s.id, productId: pid }),
                            );
                          }}
                        >
                          <option value="">—</option>
                          {!known && c && <option value={c.productId}>{names[c.productId] ?? "?"}</option>}
                          {opts.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                        {c && (
                          <div className="mt-0.5 flex justify-between text-[11px] leading-tight">
                            {c.noRecipe ? (
                              <span className="text-amber-700">reçete yok</span>
                            ) : (
                              <span
                                className={c.missing.length ? "text-amber-700" : "text-stone-500"}
                                title={c.missing.length ? `Fiyatı olmayan: ${c.missing.join(", ")}` : undefined}
                              >
                                {c.cost !== null ? formatTL(c.cost) : "…"}
                                {c.missing.length > 0 && ` (${c.missing.length} fiyatsız)`}
                              </span>
                            )}
                            {c.inheritedFrom && <span className="text-stone-400" title={`Reçete ${c.inheritedFrom} kütüphanesinden`}>↑</span>}
                          </div>
                        )}
                      </td>
                    );
                  })}
                  <td className="text-right tabular-nums">{hasItems ? formatTL(d.portionCost) : ""}</td>
                  <td className="text-right font-medium tabular-nums">{d.totalCost ? formatTL(d.totalCost) : ""}</td>
                  <td className="text-right tabular-nums text-stone-600">{d.energy ? formatNum(d.energy, 0) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
