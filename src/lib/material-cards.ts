import { db } from "@/lib/db";
import { findCol, readTable } from "@/lib/price-import";
import { cleanName, nameKey, parseNumber } from "@/lib/text";
import { isKnownUnit, normalizeUnit } from "@/lib/units";

export type CardImportResult = { rowCount: number; created: number; updated: number; unchanged: number; errors: string[] };

/**
 * Malzeme kartları ana listesini (malzeme-kartlari.xlsx) geri yükler.
 * Satır önce "Sistem No" ile, yoksa "Malzeme Kodu" ile karta eşlenir; ikisi de yoksa yeni kart açılır.
 */
export async function importMaterialCards(buffer: Buffer, fileName: string): Promise<CardImportResult> {
  const table = await readTable(buffer, fileName);
  const res: CardImportResult = { rowCount: 0, created: 0, updated: 0, unchanged: 0, errors: [] };
  let headerIdx = -1;
  let c = { id: -1, code: -1, name: -1, unit: -1, category: -1, pUnit: -1, factor: -1, active: -1 };
  for (let i = 0; i < Math.min(10, table.length); i++) {
    const h = table[i].map((x) => nameKey(x));
    const code = findCol(h, ["MALZEME KODU", "STOK KODU", "ERP KODU"]);
    const name = findCol(h, ["MALZEME ADI", "STOK ADI"]);
    if (code >= 0 && name >= 0) {
      headerIdx = i;
      c = {
        id: findCol(h, ["SİSTEM NO"]),
        code,
        name,
        unit: h.findIndex((x) => x === "BİRİM"),
        category: findCol(h, ["KATEGORİ"]),
        pUnit: findCol(h, ["ALIŞ BİRİMİ"]),
        factor: findCol(h, ["ALIŞ ÇARPANI", "ÇARPAN"]),
        active: findCol(h, ["AKTİF"]),
      };
      break;
    }
  }
  if (headerIdx < 0) return { ...res, errors: ["Dosyada 'Malzeme Kodu' ve 'Malzeme Adı' başlıklı sütunlar bulunamadı. Malzemeler sayfasından indirdiğiniz listeyi kullanın."] };

  const cards = await db.material.findMany();
  const byId = new Map(cards.map((m) => [m.id, m]));
  const byCode = new Map(cards.filter((m) => m.erpCode).map((m) => [nameKey(m.erpCode), m]));
  const seenCodes = new Map<string, number>();

  for (let i = headerIdx + 1; i < table.length; i++) {
    const r = table[i];
    const line = i + 1;
    const code = cleanName(r[c.code]);
    const name = cleanName(r[c.name]);
    const id = c.id >= 0 ? Number(r[c.id]) || 0 : 0;
    if (!code && !name && !id) continue;
    res.rowCount++;
    if (!name) {
      res.errors.push(`${line}. satır: Malzeme Adı boş`);
      continue;
    }
    const existing = (id && byId.get(id)) || (code && byCode.get(nameKey(code))) || null;
    if (!code && !existing?.erpCode) {
      res.errors.push(`${line}. satır (${name}): Malzeme Kodu boş`);
      continue;
    }
    if (code) {
      const prev = seenCodes.get(nameKey(code));
      if (prev) {
        res.errors.push(`${line}. satır (${name}): "${code}" kodu dosyada ${prev}. satırda da var`);
        continue;
      }
      seenCodes.set(nameKey(code), line);
    }
    const unitRaw = c.unit >= 0 ? cleanName(r[c.unit]) : "";
    const unit = unitRaw ? normalizeUnit(unitRaw) : (existing?.unit ?? "KİLOGRAM");
    if (!isKnownUnit(unit)) {
      res.errors.push(`${line}. satır (${name}): birim "${unitRaw}" listede yok`);
      continue;
    }
    const pRaw = c.pUnit >= 0 ? cleanName(r[c.pUnit]) : "";
    const purchaseUnit = pRaw ? normalizeUnit(pRaw) : null;
    if (purchaseUnit && !isKnownUnit(purchaseUnit)) {
      res.errors.push(`${line}. satır (${name}): alış birimi "${pRaw}" listede yok`);
      continue;
    }
    const factor = purchaseUnit && purchaseUnit !== unit ? (c.factor >= 0 ? parseNumber(r[c.factor]) : null) ?? 1 : 1;
    if (!(factor > 0)) {
      res.errors.push(`${line}. satır (${name}): alış çarpanı 0'dan büyük olmalı`);
      continue;
    }
    const activeRaw = c.active >= 0 ? nameKey(r[c.active]) : "";
    const data = {
      erpCode: code || existing?.erpCode || null,
      name,
      unit,
      category: c.category >= 0 ? cleanName(r[c.category]) || null : (existing?.category ?? null),
      purchaseUnit: purchaseUnit && purchaseUnit !== unit ? purchaseUnit : null,
      purchaseFactor: factor,
      active: activeRaw ? !["HAYIR", "H", "0", "PASİF", "FALSE"].includes(activeRaw) : (existing?.active ?? true),
    };
    try {
      if (existing) {
        const same =
          existing.erpCode === data.erpCode &&
          existing.name === data.name &&
          existing.unit === data.unit &&
          existing.category === data.category &&
          existing.purchaseUnit === data.purchaseUnit &&
          Number(existing.purchaseFactor) === data.purchaseFactor &&
          existing.active === data.active;
        if (same) {
          res.unchanged++;
          continue;
        }
        await db.material.update({ where: { id: existing.id }, data });
        res.updated++;
      } else {
        await db.material.create({ data });
        res.created++;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.errors.push(
        `${line}. satır (${name}): ` +
          (msg.includes("erpCode") ? `"${code}" kodu başka bir kartta kullanılıyor` : msg.includes("name") ? "bu adla başka bir kart var" : msg),
      );
    }
  }
  return res;
}
