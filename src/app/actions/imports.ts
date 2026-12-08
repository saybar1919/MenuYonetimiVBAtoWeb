"use server";

import { revalidatePath } from "next/cache";
import { importPrices, type PriceImportResult } from "@/lib/price-import";
import { importWorkbook, type ImportReport } from "@/lib/excel-import";
import { parseDate } from "@/lib/text";

export type PriceImportState = { error?: string; result?: PriceImportResult } | undefined;

export async function uploadPrices(_: PriceImportState, fd: FormData): Promise<PriceImportState> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Lütfen bir dosya seçin." };
  if (!/\.(xlsx|xlsm|csv|txt)$/i.test(file.name)) return { error: "Yalnızca .xlsx, .xlsm veya .csv dosyası yüklenebilir." };
  const date = parseDate(String(fd.get("date") ?? "")) ?? parseDate(new Date());
  try {
    const result = await importPrices(Buffer.from(await file.arrayBuffer()), file.name, date!);
    revalidatePath("/", "layout");
    return { result };
  } catch (e) {
    return { error: `Dosya okunamadı: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export type ExcelImportState = { error?: string; report?: ImportReport } | undefined;

export async function uploadWorkbook(_: ExcelImportState, fd: FormData): Promise<ExcelImportState> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Lütfen bir dosya seçin." };
  if (!/\.(xlsx|xlsm)$/i.test(file.name)) return { error: "Lütfen .xlsm veya .xlsx uzantılı MENÜ HAZIRLAMA dosyasını seçin." };
  try {
    const report = await importWorkbook(Buffer.from(await file.arrayBuffer()));
    revalidatePath("/", "layout");
    return { report };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}
