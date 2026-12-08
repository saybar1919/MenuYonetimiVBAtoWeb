"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { cleanName, parseNumber } from "@/lib/text";
import { rememberAlias } from "@/lib/material-match";
import { importMaterialCards } from "@/lib/material-cards";
import { isKnownUnit, normalizeUnit } from "@/lib/units";

function readMaterial(fd: FormData) {
  const name = cleanName(fd.get("name"));
  if (!name) throw new Error("Malzeme adı boş olamaz.");
  const erpCode = cleanName(fd.get("erpCode"));
  if (!erpCode) throw new Error("Malzeme kodu zorunludur (Logo stok kodu).");
  const unit = normalizeUnit(fd.get("unit") || "KİLOGRAM");
  if (!isKnownUnit(unit)) throw new Error(`Geçersiz birim: ${unit}`);
  const purchaseUnit = cleanName(fd.get("purchaseUnit")) ? normalizeUnit(fd.get("purchaseUnit")) : null;
  if (purchaseUnit && !isKnownUnit(purchaseUnit)) throw new Error(`Geçersiz alış birimi: ${purchaseUnit}`);
  const factor = purchaseUnit && purchaseUnit !== unit ? (parseNumber(fd.get("purchaseFactor")) ?? 1) : 1;
  if (factor <= 0) throw new Error("Çevrim çarpanı 0'dan büyük olmalı.");
  return {
    name,
    category: cleanName(fd.get("category")) || null,
    unit,
    erpCode,
    purchaseUnit: purchaseUnit && purchaseUnit !== unit ? purchaseUnit : null,
    purchaseFactor: factor,
    active: fd.get("active") !== null ? fd.get("active") === "on" : true,
  };
}

export type FormState = { error?: string; ok?: string } | undefined;

export async function createMaterial(_: FormState, fd: FormData): Promise<FormState> {
  let id: number;
  try {
    const m = await db.material.create({ data: readMaterial(fd) });
    id = m.id;
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath("/malzemeler");
  redirect(`/malzemeler/${id}`);
}

export async function updateMaterial(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  try {
    const data = readMaterial(fd);
    data.active = fd.get("active") === "on";
    await db.material.update({ where: { id }, data });
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath("/malzemeler");
  revalidatePath(`/malzemeler/${id}`);
  return { ok: "Kaydedildi." };
}

/** Listeden hızlı ERP kodu girişi */
export async function setErpCode(_: FormState, fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id"));
  const erpCode = cleanName(fd.get("erpCode"));
  if (!erpCode) return { error: "Malzeme kodu boş olamaz." };
  try {
    await db.material.update({ where: { id }, data: { erpCode } });
  } catch (e) {
    return { error: friendly(e) };
  }
  revalidatePath("/malzemeler");
  return { ok: "✓" };
}

export async function deleteMaterialPrice(fd: FormData) {
  const id = Number(fd.get("id"));
  const p = await db.materialPrice.delete({ where: { id } });
  revalidatePath(`/malzemeler/${p.materialId}`);
}

function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("Unique constraint") || msg.includes("P2002")) {
    if (msg.includes("erpCode")) return "Bu malzeme kodu başka bir kartta kullanılıyor.";
    return "Bu adla bir kayıt zaten var.";
  }
  return msg;
}

// ---------------------------------------------------------------- Eşleştirme

/** Kart arama (eşleştirme kutuları için): kod veya ad içinde geçen ilk 15 kart */
export async function searchMaterials(q: string) {
  const t = q.trim();
  if (t.length < 2) return [];
  return db.material.findMany({
    where: { active: true, OR: [{ name: { contains: t, mode: "insensitive" } }, { erpCode: { contains: t, mode: "insensitive" } }] },
    select: { id: true, name: true, erpCode: true, unit: true },
    orderBy: { name: "asc" },
    take: 15,
  });
}

/** Dosyadaki eşleşmeyen bir kodu/adı karta bağlar; sonraki aktarımlarda otomatik eşleşir. */
export async function linkMaterialAlias(input: { code: string | null; name: string | null; materialId: number }): Promise<FormState> {
  if (!input.materialId) return { error: "Kart seçin." };
  if (!input.code && !input.name) return { error: "Bağlanacak kod veya ad yok." };
  await rememberAlias(input.code, input.name, input.materialId);
  revalidatePath(`/malzemeler/${input.materialId}`);
  return { ok: "Bağlandı" };
}

export async function deleteMaterialAlias(fd: FormData) {
  const id = Number(fd.get("id"));
  const a = await db.materialAlias.delete({ where: { id } });
  revalidatePath(`/malzemeler/${a.materialId}`);
}

export type CardImportState = { error?: string; result?: import("@/lib/material-cards").CardImportResult } | undefined;

export async function uploadMaterialCards(_: CardImportState, fd: FormData): Promise<CardImportState> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Dosya seçin." };
  const result = await importMaterialCards(Buffer.from(await file.arrayBuffer()), file.name);
  revalidatePath("/malzemeler", "layout");
  return { result };
}
