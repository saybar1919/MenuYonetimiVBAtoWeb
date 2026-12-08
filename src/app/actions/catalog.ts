"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { cleanName, parseNumber } from "@/lib/text";
import { libraryChain } from "@/lib/cost";

export type FormState = { error?: string; ok?: string } | undefined;

function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("Unique constraint") || msg.includes("P2002")) return "Bu adla bir kayıt zaten var.";
  return msg;
}

/** Bir reçeteyi (malzemeleri, miktarları, porsiyon ve besin değerleriyle) başka bir ürüne/kitaba kopyalar. */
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
  if (!libraryId) return { error: "Reçetenin kaydedileceği kitabı seçin." };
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

// ---------------------------------------------------------------- Kitaplar

export async function createLibrary(_: FormState, fd: FormData): Promise<FormState> {
  const name = cleanName(fd.get("name"));
  const parentId = Number(fd.get("parentId")) || null;
  const copyFromId = Number(fd.get("copyFromId")) || null;
  if (!name) return { error: "Kitap adı boş olamaz." };
  let id: number;
  try {
    const lib = await db.recipeLibrary.create({ data: { name, parentId, note: cleanName(fd.get("note")) || null } });
    id = lib.id;
    if (copyFromId) await copyLibraryRecipes(copyFromId, id);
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
  if (!name) return { error: "Kitap adı boş olamaz." };
  // döngü kontrolü: üst kitap bu kitabın altında olmamalı
  let cur = parentId;
  while (cur) {
    if (cur === id) return { error: "Bir kitap kendi alt kitabına bağlanamaz." };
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

/** Reçete kitabını içindeki reçetelerle birlikte siler. Kullanan menü veya bağlı alt kitap varsa silinmez. */
export async function deleteLibrary(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  if (fd.get("confirm") !== "on") return { error: "Silmeyi onaylamak için kutucuğu işaretleyin." };
  const lib = await db.recipeLibrary.findUnique({
    where: { id },
    include: { menus: { select: { name: true } }, children: { select: { name: true } } },
  });
  if (!lib) return { error: "Kitap bulunamadı." };
  if (lib.menus.length)
    return { error: `Bu kitabı kullanan menüler var: ${lib.menus.map((m) => m.name).join(", ")}. Önce bu menülerin reçete kitabını değiştirin.` };
  if (lib.children.length)
    return { error: `Bu kitaba bağlı alt kitaplar var: ${lib.children.map((c) => c.name).join(", ")}. Önce onların üst kitap bağlantısını kaldırın.` };
  await db.recipeLibrary.delete({ where: { id } });
  revalidatePath("/kutuphaneler");
  revalidatePath("/urunler", "layout");
  redirect("/kutuphaneler");
}

/**
 * Kaynak kitapta geçerli olan tüm reçeteleri (kaynak bir üst kitaba bağlıysa oradan gelenler dahil)
 * hedef kitaba kopyalar. Hedefte zaten reçetesi olan yemekler atlanır.
 */
async function copyLibraryRecipes(sourceLibraryId: number, targetLibraryId: number) {
  const chain = await libraryChain(sourceLibraryId);
  const recipes = await db.recipe.findMany({ where: { libraryId: { in: chain } }, select: { id: true, productId: true, libraryId: true } });
  const existing = new Set(
    (await db.recipe.findMany({ where: { libraryId: targetLibraryId }, select: { productId: true } })).map((r) => r.productId),
  );
  const best = new Map<number, { id: number; rank: number }>();
  for (const r of recipes) {
    const rank = chain.indexOf(r.libraryId);
    const cur = best.get(r.productId);
    if (!cur || rank < cur.rank) best.set(r.productId, { id: r.id, rank });
  }
  for (const [productId, r] of best) {
    if (existing.has(productId)) continue;
    await copyRecipe(r.id, productId, targetLibraryId);
  }
  return best.size;
}

/** Kitap sayfasından: var olan bir yemeği bu kitaba ekler (başka kitaptaki reçetesini kopyalayarak ya da boş reçeteyle). */
export async function addProductToLibrary(_: FormState, fd: FormData): Promise<FormState> {
  const libraryId = Number(fd.get("libraryId"));
  const productId = Number(fd.get("productId"));
  const sourceRecipeId = Number(fd.get("sourceRecipeId")) || null;
  if (!libraryId || !productId) return { error: "Yemek seçin." };
  const exists = await db.recipe.findUnique({ where: { productId_libraryId: { productId, libraryId } } });
  if (exists) return { error: "Bu yemeğin bu kitapta zaten reçetesi var." };
  const r = sourceRecipeId ? await copyRecipe(sourceRecipeId, productId, libraryId) : await db.recipe.create({ data: { productId, libraryId } });
  revalidatePath(`/kutuphaneler/${libraryId}`);
  revalidatePath(`/urunler/${productId}`);
  redirect(`/receteler/${r.id}`);
}

/** Başka bir kitaptaki tüm reçeteleri bu kitaba kopyalar (bu kitapta olmayanları). */
export async function importLibraryRecipes(_: FormState, fd: FormData): Promise<FormState> {
  const libraryId = Number(fd.get("libraryId"));
  const sourceId = Number(fd.get("sourceId"));
  if (!libraryId || !sourceId || libraryId === sourceId) return { error: "Kaynak kitap seçin." };
  const before = await db.recipe.count({ where: { libraryId } });
  await copyLibraryRecipes(sourceId, libraryId);
  const after = await db.recipe.count({ where: { libraryId } });
  revalidatePath(`/kutuphaneler/${libraryId}`);
  revalidatePath("/kutuphaneler");
  return { ok: `${after - before} reçete kopyalandı. Bu kitapta zaten olan yemekler değiştirilmedi.` };
}

// ---------------------------------------------------------------- Reçeteler

/** Mevcut bir reçeteyi başka bir kitaba kopyalar (o kitaba özel farklı reçete oluşturmak için). */
export async function copyRecipeToLibrary(_: FormState, fd: FormData): Promise<FormState> {
  const recipeId = Number(fd.get("recipeId"));
  const libraryId = Number(fd.get("libraryId"));
  const src = await db.recipe.findUnique({ where: { id: recipeId } });
  if (!src || !libraryId) return { error: "Kitap seçin." };
  const exists = await db.recipe.findUnique({ where: { productId_libraryId: { productId: src.productId, libraryId } } });
  if (exists) return { error: "Bu ürünün o kitapta zaten bir reçetesi var." };
  const copy = await copyRecipe(recipeId, src.productId, libraryId);
  revalidatePath(`/urunler/${src.productId}`);
  redirect(`/receteler/${copy.id}`);
}

/** Bir ürün için belirtilen kitapta boş reçete açar. */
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

/** Ürün sayfasından: üst kitaptan gelen reçeteyi bu kitaba kopyalayıp düzenlemeye açar. */
export async function overrideRecipeInLibrary(fd: FormData) {
  const recipeId = Number(fd.get("recipeId"));
  const libraryId = Number(fd.get("libraryId"));
  const src = await db.recipe.findUniqueOrThrow({ where: { id: recipeId } });
  const exists = await db.recipe.findUnique({ where: { productId_libraryId: { productId: src.productId, libraryId } } });
  const r = exists ?? (await copyRecipe(recipeId, src.productId, libraryId));
  revalidatePath(`/urunler/${src.productId}`);
  redirect(`/receteler/${r.id}`);
}
