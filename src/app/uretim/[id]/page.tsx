import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { formatDateTR, formatNum, formatTL, GUNLER } from "@/lib/text";
import { STATUS_LABEL, computeRequirements, peopleCount } from "@/lib/production";
import { resolveRecipes } from "@/lib/cost";
import { approveOrder, deleteOrder, reloadFromMenus, reopenOrder } from "@/app/actions/production";
import { ConsumptionEditor, PortionsEditor } from "./client";

export default async function UretimEmriPage({ params }: PageProps<"/uretim/[id]">) {
  const id = Number((await params).id);
  const order = await db.productionOrder.findUnique({
    where: { id },
    include: {
      warehouse: true,
      items: { include: { menu: { include: { library: true } }, product: true }, orderBy: [{ menu: { sort: "asc" } }, { sort: "asc" }] },
      materials: { include: { material: true } },
    },
  });
  if (!order) notFound();

  // Menü blokları
  const menus = new Map<number, { menuId: number; name: string; library: string; libraryId: number; estimated: number; items: typeof order.items }>();
  for (const it of order.items) {
    const m = menus.get(it.menuId) ?? { menuId: it.menuId, name: it.menu.name, library: it.menu.library.name, libraryId: it.menu.libraryId, estimated: it.estimated, items: [] };
    m.items.push(it);
    menus.set(it.menuId, m);
  }
  const noRecipe = new Set<string>();
  for (const m of menus.values()) {
    const r = await resolveRecipes([...new Set(m.items.map((i) => i.productId))], m.libraryId);
    for (const i of m.items) if (!r.get(i.productId)?.lines.length) noRecipe.add(`${m.menuId}|${i.productId}`);
  }
  const people = peopleCount(order.items);
  const draft = order.status === "TASLAK";
  const req = draft ? await computeRequirements(order.id) : null;
  const allMaterials = order.status === "ONAYLANDI" ? await db.material.findMany({ where: { active: true }, orderBy: { name: "asc" } }) : [];

  const steps = [
    { key: "TASLAK", label: "1. Üretim sayıları" },
    { key: "ONAYLANDI", label: "2. Depo çekme listesi" },
    { key: "KAPANDI", label: "3. Gün sonu sarf" },
  ];
  const stepIdx = steps.findIndex((s) => s.key === order.status);

  return (
    <div className="max-w-6xl">
      <PageHeader
        back={{ href: "/uretim", label: "Üretim emirleri" }}
        title={
          <>
            Üretim emri #{order.id} · {formatDateTR(order.date)} <span className="text-base font-normal text-stone-500">{GUNLER[order.date.getUTCDay()]}</span>
          </>
        }
        subtitle={
          <>
            Durum: <b>{STATUS_LABEL[order.status]}</b>
            {order.warehouse && <> · Depo: {order.warehouse.name}</>} · {menus.size} menü · {formatNum(people, 0)} kişi
          </>
        }
        actions={
          <>
            {!draft && (
              <Link href={`/uretim/${order.id}/dagitim`} className="btn">
                Sarf farkını yemeklere dağıt
              </Link>
            )}
            {!draft && (
              <Link href={`/uretim/${order.id}/yazdir`} className="btn" target="_blank">
                Yazdır (mutfak + depo listesi)
              </Link>
            )}
            {order.status !== "TASLAK" && !(order.status === "ONAYLANDI" && order.materials.some((m) => m.actualQty !== null)) && (
              <form action={reopenOrder}>
                <input type="hidden" name="orderId" value={order.id} />
                <button className="btn">{order.status === "KAPANDI" ? "Kilidi aç (sarfı düzelt)" : "Taslağa geri al"}</button>
              </form>
            )}
          </>
        }
      />

      <ol className="mb-6 flex flex-wrap gap-2 text-sm">
        {steps.map((s, i) => (
          <li key={s.key} className={`rounded-full px-3 py-1 ${i < stepIdx ? "bg-brand-100 text-brand-800" : i === stepIdx ? "bg-brand-600 text-white" : "bg-stone-200 text-stone-600"}`}>
            {s.label}
          </li>
        ))}
      </ol>

      <section className="mb-8">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Üretilecek yemekler</h2>
          {draft && (
            <form action={reloadFromMenus}>
              <input type="hidden" name="orderId" value={order.id} />
              <button className="btn btn-sm" title="Menü planında sonradan değişen yemekleri emre yeniden yükler">
                Menü planından yeniden yükle
              </button>
            </form>
          )}
        </div>
        <PortionsEditor
          orderId={order.id}
          editable={draft}
          menus={[...menus.values()].map((m) => ({
            menuId: m.menuId,
            name: m.name,
            library: m.library,
            estimated: m.estimated,
            items: m.items.map((i) => ({ id: i.id, slotLabel: i.slotLabel, product: i.product.name, portions: i.portions, noRecipe: noRecipe.has(`${m.menuId}|${i.productId}`) })),
          }))}
        />
      </section>

      {draft && req && (
        <section>
          <h2 className="mb-1 font-semibold">Hammadde ihtiyacı (önizleme)</h2>
          <p className="mb-2 text-sm text-stone-600">
            Her yemeğin, menünün kitabındaki reçetesi × gerçek üretim sayısı. Emri onaylayınca bu liste depoya gönderilecek liste olarak sabitlenir.
          </p>
          {req.missing.length > 0 && (
            <p className="mb-2 text-sm text-amber-800">
              Reçetesi olmadığı için listeye girmeyen yemekler: {req.missing.map((m) => `${m.product} (${m.menu})`).join(", ")}
            </p>
          )}
          <RequirementTable rows={req.requirements.map((r) => ({ ...r, planned: r.qty }))} />
          <div className="mt-2 text-sm">
            Planlanan maliyet: <b>{formatTL(req.cost)}</b> · kişi başı <b>{formatTL(people ? req.cost / people : 0)}</b>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <form action={approveOrder}>
              <input type="hidden" name="orderId" value={order.id} />
              <button className="btn btn-primary" disabled={req.requirements.length === 0}>
                Emri onayla ve depo çekme listesini oluştur
              </button>
            </form>
            <form action={deleteOrder}>
              <input type="hidden" name="orderId" value={order.id} />
              <button className="btn btn-danger">Emri sil</button>
            </form>
          </div>
        </section>
      )}

      {!draft && (
        <section>
          <h2 className="mb-1 font-semibold">{order.status === "KAPANDI" ? "Kesinleşmiş sarf" : "Depo çekme listesi ve gün sonu fiili sarf"}</h2>
          <p className="mb-3 text-sm text-stone-600">
            {order.status === "KAPANDI"
              ? `Maliyet ${order.closedAt ? formatDateTR(order.closedAt) : ""} tarihinde kesinleşti.`
              : "Gün sonunda depodan mutfağa gerçekten çıkan miktarları yazın ve kesinleştirin. Birim fiyatlar emir tarihindeki son alış fiyatıdır."}
          </p>
          <ConsumptionEditor
            key={order.updatedAt.toISOString()}
            orderId={order.id}
            editable={order.status === "ONAYLANDI"}
            people={people}
            materials={allMaterials.map((m) => ({ id: m.id, name: m.name, unit: m.unit, category: m.category }))}
            lines={order.materials
              .sort((a, b) => (a.material.category ?? "").localeCompare(b.material.category ?? "", "tr") || a.material.name.localeCompare(b.material.name, "tr"))
              .map((m) => ({
                materialId: m.materialId,
                code: m.material.erpCode,
                name: m.material.name,
                category: m.material.category,
                unit: m.material.unit,
                planned: Number(m.plannedQty),
                actual: m.actualQty === null ? null : Number(m.actualQty),
                price: m.unitPrice === null ? null : Number(m.unitPrice),
              }))}
          />
        </section>
      )}
    </div>
  );
}

function RequirementTable({
  rows,
}: {
  rows: { materialId: number; code: string | null; name: string; category: string | null; unit: string; purchaseUnit: string | null; purchaseFactor: number; planned: number; price: number | null }[];
}) {
  return (
    <div className="card overflow-x-auto p-0">
      <table className="table">
        <thead>
          <tr>
            <th>Kategori</th>
            <th>Malzeme</th>
            <th className="text-right">Miktar</th>
            <th>Birim</th>
            <th className="text-right">Alış biriminde</th>
            <th className="text-right">Birim fiyat</th>
            <th className="text-right">Tutar</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.materialId}>
              <td className="text-stone-600">{r.category}</td>
              <td>
                {r.code && <span className="mr-1 font-mono text-xs text-stone-500">{r.code}</span>}
                {r.name}
              </td>
              <td className="text-right font-medium tabular-nums">{formatNum(r.planned, 3)}</td>
              <td className="text-stone-600">{r.unit}</td>
              <td className="text-right text-stone-600 tabular-nums">
                {r.purchaseUnit && r.purchaseFactor !== 1 ? `${formatNum(r.planned / r.purchaseFactor, 2)} ${r.purchaseUnit}` : ""}
              </td>
              <td className="text-right tabular-nums text-stone-600">{r.price != null ? formatTL(r.price, 4) : <span className="badge badge-warn">fiyat yok</span>}</td>
              <td className="text-right tabular-nums">{r.price != null ? formatTL(r.planned * r.price) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
