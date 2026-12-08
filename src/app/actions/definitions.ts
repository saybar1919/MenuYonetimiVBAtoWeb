"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { cleanName } from "@/lib/text";
import { CATEGORIES } from "@/lib/categories";
import type { FormState } from "./catalog";

const up = (v: FormDataEntryValue | null) => cleanName(v).toLocaleUpperCase("tr-TR");

function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("Unique constraint") || msg.includes("P2002")) return "Bu adla bir kayıt zaten var.";
  return msg;
}

function refresh() {
  revalidatePath("/tanimlar");
  revalidatePath("/urunler", "layout");
}

export async function addStandardCategories(): Promise<FormState> {
  const max = (await db.category.aggregate({ _max: { sort: true } }))._max.sort ?? 0;
  let n = 0;
  for (const [i, c] of CATEGORIES.entries()) {
    const exists = await db.category.findUnique({ where: { name: c.name } });
    if (exists) continue;
    await db.category.create({ data: { name: c.name, group: c.group, sort: max + i + 1 } });
    n++;
  }
  refresh();
  return { ok: n ? `${n} kategori eklendi.` : "Standart kategorilerin hepsi zaten var." };
}

export async function saveCategory(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id")) || null;
  const name = up(fd.get("name"));
  const group = String(fd.get("group") || "TABLDOT");
  const sort = Number(fd.get("sort")) || 0;
  if (!name) return { error: "Kategori adı boş olamaz." };
  try {
    if (id) await db.category.update({ where: { id }, data: { name, group, sort } });
    else {
      const max = (await db.category.aggregate({ _max: { sort: true } }))._max.sort ?? 0;
      await db.category.create({ data: { name, group, sort: sort || max + 1 } });
    }
  } catch (e) {
    return { error: friendly(e) };
  }
  refresh();
  return { ok: id ? "Kaydedildi." : `"${name}" kategorisi eklendi.` };
}

export async function deleteCategory(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  const used = await db.product.count({ where: { categoryId: id } });
  if (used) return { error: `Bu kategoride ${used} yemek var; önce yemeklerin kategorisini değiştirin.` };
  await db.menuSlot.updateMany({ where: { categoryId: id }, data: { categoryId: null } });
  await db.category.delete({ where: { id } });
  refresh();
  return { ok: "Silindi." };
}

export async function saveProductType(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id")) || null;
  const categoryId = Number(fd.get("categoryId"));
  const name = up(fd.get("name"));
  if (!name || !categoryId) return { error: "Tür adı boş olamaz." };
  try {
    if (id) await db.productType.update({ where: { id }, data: { name } });
    else await db.productType.create({ data: { name, categoryId } });
  } catch (e) {
    return { error: friendly(e) };
  }
  refresh();
  return { ok: id ? "Kaydedildi." : `"${name}" eklendi.` };
}

export async function deleteProductType(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  await db.product.updateMany({ where: { productTypeId: id }, data: { productTypeId: null } });
  await db.productType.delete({ where: { id } });
  refresh();
  return { ok: "Silindi." };
}

export async function saveTag(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id")) || null;
  const name = up(fd.get("name"));
  if (!name) return { error: "Etiket adı boş olamaz." };
  try {
    if (id) await db.contentTag.update({ where: { id }, data: { name } });
    else await db.contentTag.create({ data: { name } });
  } catch (e) {
    return { error: friendly(e) };
  }
  refresh();
  return { ok: id ? "Kaydedildi." : `"${name}" eklendi.` };
}

export async function deleteTag(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  await db.contentTag.delete({ where: { id } });
  refresh();
  return { ok: "Silindi." };
}
