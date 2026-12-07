"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { cleanName, parseNumber } from "@/lib/text";

function readMaterial(fd: FormData) {
  const name = cleanName(fd.get("name"));
  if (!name) throw new Error("Malzeme adı boş olamaz.");
  const factor = parseNumber(fd.get("purchaseFactor")) ?? 1;
  if (factor <= 0) throw new Error("Çevrim çarpanı 0'dan büyük olmalı.");
  return {
    name,
    category: cleanName(fd.get("category")) || null,
    unit: cleanName(fd.get("unit")) || "KİLOGRAM",
    erpCode: cleanName(fd.get("erpCode")) || null,
    purchaseUnit: cleanName(fd.get("purchaseUnit")) || null,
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
  const erpCode = cleanName(fd.get("erpCode")) || null;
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
    if (msg.includes("erpCode")) return "Bu ERP kodu başka bir malzemede kullanılıyor.";
    return "Bu adla bir kayıt zaten var.";
  }
  return msg;
}
