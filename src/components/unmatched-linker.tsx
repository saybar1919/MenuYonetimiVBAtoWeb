"use client";
import { useState, useTransition } from "react";
import { linkMaterialAlias, searchMaterials } from "@/app/actions/materials";

type Opt = { id: number; name: string; erpCode: string | null; unit: string };

/**
 * Dosyada hiçbir kartla eşleşmeyen satırlar: her biri için kart arayıp bağlama ya da yeni kart açma.
 * Bağlanan kod/ad hatırlanır; dosyayı tekrar yükleyince bu satırlar otomatik eşleşir.
 */
export function UnmatchedLinker({ rows, onLinked }: { rows: { code: string; name?: string }[]; onLinked?: () => void }) {
  if (rows.length === 0) return null;
  return (
    <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
      <p className="mb-2 text-amber-900">
        <b>{rows.length}</b> satır hiçbir malzeme kartıyla eşleşmedi ve aktarılmadı. Her birini mevcut bir karta bağlayın ya da yeni kart açın; sonra
        dosyayı tekrar yükleyin. Bağladığınız kodlar hatırlanır.
      </p>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-stone-500">
            <th className="py-1">Dosyadaki kod</th>
            <th>Dosyadaki ad</th>
            <th>Bağlanacak malzeme kartı</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <LinkRow key={`${r.code}|${r.name}|${i}`} code={r.code} name={r.name ?? ""} onLinked={onLinked} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LinkRow({ code, name, onLinked }: { code: string; name: string; onLinked?: () => void }) {
  const [q, setQ] = useState(name || code);
  const [opts, setOpts] = useState<Opt[]>([]);
  const [sel, setSel] = useState<number | "">("");
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const search = (v: string) => {
    setQ(v);
    start(async () => {
      const res = await searchMaterials(v);
      setOpts(res);
      setSel(res[0]?.id ?? "");
    });
  };
  const link = () => {
    if (!sel) return;
    start(async () => {
      const res = await linkMaterialAlias({ code: code || null, name: name || null, materialId: Number(sel) });
      if (res?.error) setError(res.error);
      else {
        setDone(opts.find((o) => o.id === sel)?.name ?? "bağlandı");
        onLinked?.();
      }
    });
  };
  const newHref = `/malzemeler?yeni=1&kod=${encodeURIComponent(code)}&ad=${encodeURIComponent(name)}`;

  return (
    <tr className="border-t border-amber-200 align-top">
      <td className="py-1 pr-2 font-mono text-xs">{code || "—"}</td>
      <td className="py-1 pr-2">{name || "—"}</td>
      <td className="py-1 pr-2">
        {done ? (
          <span className="text-brand-700">✓ {done}</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            <input
              value={q}
              onChange={(e) => search(e.target.value)}
              onFocus={() => opts.length === 0 && search(q)}
              placeholder="Kart ara (kod veya ad)…"
              className="input w-48 py-1 text-xs"
            />
            <select value={sel} onChange={(e) => setSel(Number(e.target.value))} className="input w-64 py-1 text-xs">
              {opts.length === 0 && <option value="">{pending ? "aranıyor…" : "— önce arayın —"}</option>}
              {opts.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.erpCode ?? "kodsuz"} · {o.name} ({o.unit})
                </option>
              ))}
            </select>
          </div>
        )}
        {error && <span className="text-xs text-red-600">{error}</span>}
      </td>
      <td className="whitespace-nowrap py-1 text-right">
        {!done && (
          <>
            <button type="button" className="btn btn-sm" disabled={!sel || pending} onClick={link}>
              Bağla
            </button>{" "}
            <a href={newHref} target="_blank" className="link text-xs">
              yeni kart aç
            </a>
          </>
        )}
      </td>
    </tr>
  );
}
