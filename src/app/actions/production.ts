"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { computeRequirements } from "@/lib/production";
import { loadPriceBook, priceAt } from "@/lib/cost";
import { parseDate, parseNumber, formatDateTR } from "@/lib/text";

export type FormState = { error?: string; ok?: string } | undefined;

const path = (id: number) => `/uretim/${id}`;

async function assertStatus(orderId: number, allowed: string[]) {
  const o = await db.productionOrder.findUniqueOrThrow({ where: { id: orderId } });
  if (!allowed.includes(o.status)) throw new Error("Bu emir bu aşamada değiştirilemez.");
  return o;
}

/** Seçilen günün menülerinden üretim emri oluşturur. Gerçek üretim sayısı başlangıçta menüdeki tahmini sayıdır. */
async function itemsForDate(date: Date) {
  const days = await db.menuDay.findMany({
    where: { date, menu: { active: true }, items: { some: {} } },
    include: { menu: true, items: { include: { slot: true } } },
    orderBy: { menu: { sort: "asc" } },
  });
  return days.flatMap((d) =>
    d.items
      .sort((a, b) => a.slot.sort - b.slot.sort)
      .map((it) => ({
        menuId: d.menuId,
        slotLabel: it.slot.label,
        sort: it.slot.sort,
        productId: it.productId,
        estimated: d.estimatedCount,
        portions: d.estimatedCount,
      })),
  );
}

export async function createOrder(_: FormState, fd: FormData): Promise<FormState> {
  const date = parseDate(String(fd.get("date") ?? ""));
  const warehouseId = Number(fd.get("warehouseId")) || null;
  if (!date) return { error: "Tarih seçin." };
  const items = await itemsForDate(date);
  if (items.length === 0) return { error: `${formatDateTR(date)} için planlanmış menü bulunamadı. Önce menü planlamasında o güne yemek girin.` };
  const existing = await db.productionOrder.findFirst({ where: { date } });
  if (existing && fd.get("force") !== "1") {
    return { error: `${formatDateTR(date)} için zaten bir üretim emri var (No ${existing.id}). Yine de yeni emir açmak için kutucuğu işaretleyin.` };
  }
  const order = await db.productionOrder.create({ data: { date, warehouseId, items: { create: items } } });
  revalidatePath("/uretim");
  redirect(path(order.id));
}

/** Menünün tüm yemeklerine aynı gerçek üretim sayısını yazar */
export async function setMenuPortions(input: { orderId: number; menuId: number; portions: number }) {
  await assertStatus(input.orderId, ["TASLAK"]);
  const n = Math.max(0, Math.round(input.portions || 0));
  await db.productionOrderItem.updateMany({ where: { orderId: input.orderId, menuId: input.menuId }, data: { portions: n } });
  revalidatePath(path(input.orderId));
}

export async function setItemPortions(input: { orderId: number; itemId: number; portions: number }) {
  await assertStatus(input.orderId, ["TASLAK"]);
  const n = Math.max(0, Math.round(input.portions || 0));
  await db.productionOrderItem.update({ where: { id: input.itemId }, data: { portions: n } });
  revalidatePath(path(input.orderId));
}

/** Menüde sonradan yapılan değişiklikleri emre yeniden yükler; girilmiş gerçek sayılar menü bazında korunur. */
export async function reloadFromMenus(fd: FormData) {
  const orderId = Number(fd.get("orderId"));
  const order = await assertStatus(orderId, ["TASLAK"]);
  const old = await db.productionOrderItem.findMany({ where: { orderId } });
  const keep = new Map(old.map((i) => [i.menuId, i.portions]));
  const items = await itemsForDate(order.date);
  await db.$transaction([
    db.productionOrderItem.deleteMany({ where: { orderId } }),
    db.productionOrderItem.createMany({ data: items.map((i) => ({ ...i, orderId, portions: keep.get(i.menuId) ?? i.portions })) }),
  ]);
  revalidatePath(path(orderId));
}

/** Emri onaylar: hammadde listesini (planlanan miktar ve o günkü birim fiyat) sabitler. */
export async function approveOrder(fd: FormData) {
  const orderId = Number(fd.get("orderId"));
  await assertStatus(orderId, ["TASLAK"]);
  const { requirements, cells } = await computeRequirements(orderId);
  await db.$transaction([
    db.productionOrderAllocation.deleteMany({ where: { orderId } }),
    db.productionOrderAllocation.createMany({
      data: cells.map((c) => ({ orderId, materialId: c.materialId, productId: c.productId, recipeId: c.recipeId, plannedQty: c.qty })),
    }),
    db.productionOrderMaterial.deleteMany({ where: { orderId } }),
    db.productionOrderMaterial.createMany({
      data: requirements.map((r) => ({ orderId, materialId: r.materialId, plannedQty: r.qty, unitPrice: r.price })),
    }),
    db.productionOrder.update({ where: { id: orderId }, data: { status: "ONAYLANDI", approvedAt: new Date() } }),
  ]);
  revalidatePath(path(orderId));
  revalidatePath("/uretim");
}

/** Onaylı emri taslağa geri alır (fiili sarf girilmemişse). */
export async function reopenOrder(fd: FormData) {
  const orderId = Number(fd.get("orderId"));
  const o = await db.productionOrder.findUniqueOrThrow({ where: { id: orderId } });
  if (o.status === "KAPANDI") {
    await db.productionOrder.update({ where: { id: orderId }, data: { status: "ONAYLANDI", closedAt: null } });
  } else if (o.status === "ONAYLANDI") {
    const entered = await db.productionOrderMaterial.count({ where: { orderId, actualQty: { not: null } } });
    if (entered > 0) throw new Error("Fiili sarf girilmiş bir emir taslağa alınamaz.");
    await db.$transaction([
      db.productionOrderAllocation.deleteMany({ where: { orderId } }),
      db.productionOrderMaterial.deleteMany({ where: { orderId } }),
      db.productionOrder.update({ where: { id: orderId }, data: { status: "TASLAK", approvedAt: null } }),
    ]);
  }
  revalidatePath(path(orderId));
  revalidatePath("/uretim");
}

export async function deleteOrder(fd: FormData) {
  const orderId = Number(fd.get("orderId"));
  await assertStatus(orderId, ["TASLAK"]);
  await db.productionOrder.delete({ where: { id: orderId } });
  revalidatePath("/uretim");
  redirect("/uretim");
}

/**
 * Gün sonu fiili sarf: depodan gerçekten çıkan miktarlar.
 * Listede olmayan malzeme de eklenebilir (planlanan 0). close=true ise emir kesinleşir.
 */
export async function saveConsumption(input: {
  orderId: number;
  lines: { materialId: number; actual: string }[];
  close: boolean;
}): Promise<FormState> {
  const order = await db.productionOrder.findUniqueOrThrow({ where: { id: input.orderId }, include: { materials: true } });
  if (order.status === "TASLAK") return { error: "Önce emri onaylayın." };
  if (order.status === "KAPANDI") return { error: "Emir kesinleşmiş. Değiştirmek için önce kilidi açın." };
  const existing = new Map(order.materials.map((m) => [m.materialId, m]));
  const newIds = input.lines.map((l) => l.materialId).filter((id) => !existing.has(id));
  const book = await loadPriceBook(newIds, order.date);
  for (const l of input.lines) {
    const raw = l.actual.trim();
    const q = raw === "" ? null : parseNumber(raw);
    if (raw !== "" && (q === null || q < 0)) return { error: "Fiili miktarlar sayı olmalı ve negatif olamaz." };
    const row = existing.get(l.materialId);
    if (row) {
      await db.productionOrderMaterial.update({ where: { id: row.id }, data: { actualQty: q } });
    } else if (q !== null) {
      await db.productionOrderMaterial.create({
        data: { orderId: order.id, materialId: l.materialId, plannedQty: 0, actualQty: q, unitPrice: priceAt(book, l.materialId, order.date) },
      });
    }
  }
  if (input.close) {
    const missing = await db.productionOrderMaterial.count({ where: { orderId: order.id, actualQty: null } });
    if (missing > 0) {
      revalidatePath(path(order.id));
      return { error: `${missing} malzemenin fiili miktarı boş. Kesinleştirmek için hepsini doldurun (çıkış olmadıysa 0 yazın).` };
    }
    await db.productionOrder.update({ where: { id: order.id }, data: { status: "KAPANDI", closedAt: new Date() } });
  }
  revalidatePath(path(order.id));
  revalidatePath("/uretim");
  return { ok: input.close ? "Sarf kesinleşti." : "Kaydedildi." };
}

/**
 * Sarf dağıtımını kaydeder. Her satır için hücreler (yemek başına miktar) verilir;
 * qty null ise o satır elle dağıtılmamış sayılır ve orantılı dağıtıma döner.
 */
export async function saveAllocations(input: {
  orderId: number;
  rows: { materialId: number; manual: boolean; cells: { productId: number; recipeId: number; qty: string }[] }[];
}): Promise<FormState> {
  const order = await db.productionOrder.findUniqueOrThrow({ where: { id: input.orderId } });
  if (order.status !== "ONAYLANDI") return { error: order.status === "KAPANDI" ? "Emir kesinleşmiş. Değiştirmek için önce kilidi açın." : "Önce emri onaylayın." };
  for (const row of input.rows) {
    if (!row.manual) {
      await db.productionOrderAllocation.updateMany({ where: { orderId: order.id, materialId: row.materialId }, data: { allocatedQty: null } });
      continue;
    }
    for (const c of row.cells) {
      const raw = c.qty.trim();
      const q = raw === "" ? 0 : parseNumber(raw);
      if (q === null || q < 0) return { error: "Dağıtım miktarları sayı olmalı ve negatif olamaz." };
      await db.productionOrderAllocation.upsert({
        where: { orderId_materialId_productId_recipeId: { orderId: order.id, materialId: row.materialId, productId: c.productId, recipeId: c.recipeId } },
        update: { allocatedQty: q },
        create: { orderId: order.id, materialId: row.materialId, productId: c.productId, recipeId: c.recipeId, plannedQty: 0, allocatedQty: q },
      });
    }
  }
  revalidatePath(path(order.id), "layout");
  return { ok: "Dağıtım kaydedildi." };
}
