"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { cleanName, parseNumber } from "@/lib/text";

export type FormState = { error?: string; ok?: string } | undefined;

function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("Unique constraint") || msg.includes("P2002")) return "Bu adla bir kayıt zaten var.";
  return msg;
}

/** Bir reçeteyi (malzemeleri, miktarları, porsiyon ve besin değerleriyle) başka bir ürüne/kütüphaneye kopyalar. */
async function copyRecipe(sourceId: number, productId: number, libraryId: number) {
  const src = await db.recipe.findUniqueOrThrow({ where: { id: sourceId }, include: { lines: true } });
  return db.recipe.create({
    data: {
      productId,
      libraryId,
      portionGram: src.portionGram,
      energy: src.energy,
      protein: src.protein,
      fat: src.fat,
      carb: src.carb,
      note: src.note,
      sourceRecipeId: src.id,
      lines: { create: src.lines.map((l) => ({ materialId: l.materialId, quantity: l.quantity, sort: l.sort })) },
    },
  });
}

// ---------------------------------------------------------------- Ürünler

export async function createProduct(_: FormState, fd: FormData): Promise<FormState> {
  const name = cleanName(fd.get("name"));
  const categoryId = Number(fd.get("categoryId"));
  const productTypeId = Number(fd.get("productTypeId")) || null;
  const tagIds = fd.getAll("tagIds").map(Number).filter(Boolean);
  const sourceRecipeId = Number(fd.get("sourceRecipeId")) || null;
  const libraryId = Number(fd.get("libraryId"));
  if (!name) return { error: "Ürün adı boş olamaz." };
  if (!categoryId) return { error: "Kategori seçin." };
  if (!libraryId) return { error: "Reçetenin kaydedileceği kütüphaneyi seçin." };
  let recipeId: number;
  try {
    const product = await db.product.create({
      data: { name, categoryId, productTypeId, contentTags: { connect: tagIds.map((id) => ({ id })) } },
    });
    const recipe = sourceRecipeId
      ? await copyRecipe(sourceRecipeId, product.id, libraryId)
      : await db.recipe.create({ data: { productId: product.id, libraryId } });
    recipeId = recipe.id;
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath("/urunler");
  redirect(`/receteler/${recipeId}`);
}

export async function updateProduct(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  const name = cleanName(fd.get("name"));
  if (!name) return { error: "Ürün adı boş olamaz." };
  const tagIds = fd.getAll("tagIds").map(Number).filter(Boolean);
  try {
    await db.product.update({
      where: { id },
      data: {
        name,
        categoryId: Number(fd.get("categoryId")),
        productTypeId: Number(fd.get("productTypeId")) || null,
        active: fd.get("active") === "on",
        note: cleanName(fd.get("note")) || null,
        contentTags: { set: tagIds.map((id) => ({ id })) },
      },
    });
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath(`/urunler/${id}`);
  revalidatePath("/urunler");
  return { ok: "Kaydedildi." };
}

export async function createProductType(_: FormState, fd: FormData): Promise<FormState> {
  const name = cleanName(fd.get("name")).toLocaleUpperCase("tr-TR");
  const categoryId = Number(fd.get("categoryId"));
  if (!name || !categoryId) return { error: "Kategori ve tür adı gerekli." };
  try {
    await db.productType.create({ data: { name, categoryId } });
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath("/urunler", "layout");
  return { ok: `"${name}" türü eklendi.` };
}

// ---------------------------------------------------------------- Kütüphaneler

export async function createLibrary(_: FormState, fd: FormData): Promise<FormState> {
  const name = cleanName(fd.get("name"));
  const parentId = Number(fd.get("parentId")) || null;
  if (!name) return { error: "Kütüphane adı boş olamaz." };
  let id: number;
  try {
    const lib = await db.recipeLibrary.create({ data: { name, parentId, note: cleanName(fd.get("note")) || null } });
    id = lib.id;
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath("/kutuphaneler");
  redirect(`/kutuphaneler/${id}`);
}

export async function updateLibrary(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  const name = cleanName(fd.get("name"));
  const parentId = Number(fd.get("parentId")) || null;
  if (!name) return { error: "Kütüphane adı boş olamaz." };
  // döngü kontrolü: üst kütüphane bu kütüphanenin altında olmamalı
  let cur = parentId;
  while (cur) {
    if (cur === id) return { error: "Bir kütüphane kendi alt kütüphanesine bağlanamaz." };
    cur = (await db.recipeLibrary.findUnique({ where: { id: cur } }))?.parentId ?? null;
  }
  try {
    await db.recipeLibrary.update({ where: { id }, data: { name, parentId, note: cleanName(fd.get("note")) || null } });
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath("/kutuphaneler", "layout");
  return { ok: "Kaydedildi." };
}

// ---------------------------------------------------------------- Reçeteler

/** Mevcut bir reçeteyi başka bir kütüphaneye kopyalar (o kütüphaneye özel farklı reçete oluşturmak için). */
export async function copyRecipeToLibrary(_: FormState, fd: FormData): Promise<FormState> {
  const recipeId = Number(fd.get("recipeId"));
  const libraryId = Number(fd.get("libraryId"));
  const src = await db.recipe.findUnique({ where: { id: recipeId } });
  if (!src || !libraryId) return { error: "Kütüphane seçin." };
  const exists = await db.recipe.findUnique({ where: { productId_libraryId: { productId: src.productId, libraryId } } });
  if (exists) return { error: "Bu ürünün o kütüphanede zaten bir reçetesi var." };
  const copy = await copyRecipe(recipeId, src.productId, libraryId);
  revalidatePath(`/urunler/${src.productId}`);
  redirect(`/receteler/${copy.id}`);
}

/** Bir ürün için belirtilen kütüphanede boş reçete açar. */
export async function createEmptyRecipe(fd: FormData) {
  const productId = Number(fd.get("productId"));
  const libraryId = Number(fd.get("libraryId"));
  const exists = await db.recipe.findUnique({ where: { productId_libraryId: { productId, libraryId } } });
  const r = exists ?? (await db.recipe.create({ data: { productId, libraryId } }));
  redirect(`/receteler/${r.id}`);
}

export type RecipePayload = {
  id: number;
  portionGram: string;
  energy: string;
  protein: string;
  fat: string;
  carb: string;
  note: string;
  lines: { materialId: number; quantity: string }[];
};

export async function saveRecipe(payload: RecipePayload): Promise<FormState> {
  const lines = payload.lines
    .map((l, i) => ({ materialId: Number(l.materialId), quantity: parseNumber(l.quantity), sort: i }))
    .filter((l) => l.materialId);
  const bad = lines.find((l) => l.quantity === null || l.quantity < 0);
  if (bad) return { error: "Her malzeme satırına geçerli bir miktar girin." };
  const recipe = await db.recipe.findUnique({ where: { id: payload.id } });
  if (!recipe) return { error: "Reçete bulunamadı." };
  await db.$transaction([
    db.recipe.update({
      where: { id: payload.id },
      data: {
        portionGram: parseNumber(payload.portionGram),
        energy: parseNumber(payload.energy),
        protein: parseNumber(payload.protein),
        fat: parseNumber(payload.fat),
        carb: parseNumber(payload.carb),
        note: cleanName(payload.note) || null,
      },
    }),
    db.recipeLine.deleteMany({ where: { recipeId: payload.id } }),
    db.recipeLine.createMany({ data: lines.map((l) => ({ recipeId: payload.id, materialId: l.materialId, quantity: l.quantity!, sort: l.sort })) }),
  ]);
  revalidatePath(`/receteler/${payload.id}`);
  revalidatePath(`/urunler/${recipe.productId}`);
  return { ok: "Reçete kaydedildi." };
}

export async function deleteRecipe(fd: FormData) {
  const id = Number(fd.get("id"));
  const r = await db.recipe.delete({ where: { id } });
  revalidatePath(`/urunler/${r.productId}`);
  redirect(`/urunler/${r.productId}`);
}

/** Ürün sayfasından: üst kütüphaneden gelen reçeteyi bu kütüphaneye kopyalayıp düzenlemeye açar. */
export async function overrideRecipeInLibrary(fd: FormData) {
  const recipeId = Number(fd.get("recipeId"));
  const libraryId = Number(fd.get("libraryId"));
  const src = await db.recipe.findUniqueOrThrow({ where: { id: recipeId } });
  const exists = await db.recipe.findUnique({ where: { productId_libraryId: { productId: src.productId, libraryId } } });
  const r = exists ?? (await copyRecipe(recipeId, src.productId, libraryId));
  revalidatePath(`/urunler/${src.productId}`);
  redirect(`/receteler/${r.id}`);
}
