"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { cleanName } from "@/lib/text";

export type FormState = { error?: string; ok?: string } | undefined;

function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("Unique constraint") || msg.includes("P2002")) return "Bu adla bir menü zaten var.";
  return msg;
}

function readMenu(fd: FormData) {
  const name = cleanName(fd.get("name"));
  if (!name) throw new Error("Menü adı boş olamaz.");
  const libraryId = Number(fd.get("libraryId"));
  if (!libraryId) throw new Error("Reçete kütüphanesi seçin.");
  return {
    name,
    institution: cleanName(fd.get("institution")) || null,
    meal: cleanName(fd.get("meal")) || null,
    listName: cleanName(fd.get("listName")) || null,
    libraryId,
  };
}

export async function createMenu(_: FormState, fd: FormData): Promise<FormState> {
  let id: number;
  try {
    const data = readMenu(fd);
    const preset = String(fd.get("preset") ?? "tabldot");
    const categories = await db.category.findMany({ orderBy: { sort: "asc" } });
    let slots: { label: string; categoryId: number | null }[];
    if (preset === "tabldot") {
      slots = categories.filter((c) => c.group === "TABLDOT").map((c) => ({ label: c.name, categoryId: c.id }));
    } else {
      const cat = categories.find((c) => String(c.id) === preset) ?? null;
      const n = Math.min(15, Math.max(1, Number(fd.get("slotCount")) || 5));
      slots = Array.from({ length: n }, (_, i) => ({ label: `ÇEŞİT ${i + 1}`, categoryId: cat?.id ?? null }));
    }
    const max = await db.menu.aggregate({ _max: { sort: true } });
    const menu = await db.menu.create({
      data: { ...data, sort: (max._max.sort ?? 0) + 1, slots: { create: slots.map((s, i) => ({ ...s, sort: i + 1 })) } },
    });
    id = menu.id;
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath("/menuler");
  redirect(`/menuler/${id}`);
}

export async function updateMenu(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  try {
    await db.menu.update({ where: { id }, data: { ...readMenu(fd), active: fd.get("active") === "on" } });
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath("/menuler", "layout");
  return { ok: "Kaydedildi." };
}

export async function saveSlots(_: FormState, fd: FormData): Promise<FormState> {
  const menuId = Number(fd.get("menuId"));
  const ids = fd.getAll("slotId").map(Number);
  const labels = fd.getAll("label").map((v) => cleanName(v));
  const cats = fd.getAll("categoryId").map((v) => Number(v) || null);
  for (const [i, id] of ids.entries()) {
    if (!labels[i]) return { error: "Çeşit adları boş olamaz." };
    await db.menuSlot.update({ where: { id }, data: { label: labels[i], categoryId: cats[i], sort: i + 1 } });
  }
  revalidatePath(`/menuler/${menuId}`, "layout");
  return { ok: "Çeşitler kaydedildi." };
}

export async function addSlot(fd: FormData) {
  const menuId = Number(fd.get("menuId"));
  const count = await db.menuSlot.count({ where: { menuId } });
  await db.menuSlot.create({ data: { menuId, sort: count + 1, label: `ÇEŞİT ${count + 1}` } });
  revalidatePath(`/menuler/${menuId}`, "layout");
}

export async function deleteSlot(fd: FormData) {
  const id = Number(fd.get("id"));
  const slot = await db.menuSlot.delete({ where: { id } });
  revalidatePath(`/menuler/${slot.menuId}`, "layout");
}

// ---------------------------------------------------------------- Planlama

async function ensureDay(menuId: number, date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error("Geçersiz tarih");
  return db.menuDay.upsert({
    where: { menuId_date: { menuId, date: d } },
    update: {},
    create: { menuId, date: d },
  });
}

export async function setDayItem(input: { menuId: number; date: string; slotId: number; productId: number | null }) {
  const day = await ensureDay(input.menuId, input.date);
  if (input.productId) {
    await db.menuDayItem.upsert({
      where: { menuDayId_slotId: { menuDayId: day.id, slotId: input.slotId } },
      update: { productId: input.productId },
      create: { menuDayId: day.id, slotId: input.slotId, productId: input.productId },
    });
  } else {
    await db.menuDayItem.deleteMany({ where: { menuDayId: day.id, slotId: input.slotId } });
  }
  revalidatePath(`/menuler/${input.menuId}/plan`);
}

export async function setDayCount(input: { menuId: number; date: string; count: number }) {
  const day = await ensureDay(input.menuId, input.date);
  const count = Math.max(0, Math.round(Number(input.count) || 0));
  await db.menuDay.update({ where: { id: day.id }, data: { estimatedCount: count } });
  revalidatePath(`/menuler/${input.menuId}/plan`);
}

/** Seçilen ayın tüm günlerine aynı tahmini üretim sayısını yazar (yalnız boş olanlara veya tümüne). */
export async function fillCounts(input: { menuId: number; dates: string[]; count: number; onlyEmpty: boolean }) {
  for (const date of input.dates) {
    const day = await ensureDay(input.menuId, date);
    if (input.onlyEmpty && day.estimatedCount > 0) continue;
    await db.menuDay.update({ where: { id: day.id }, data: { estimatedCount: Math.max(0, Math.round(input.count)) } });
  }
  revalidatePath(`/menuler/${input.menuId}/plan`);
}
