import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { cleanName, nameKey, parseDate, parseNumber } from "@/lib/text";

/**
 * "MENÜ HAZIRLAMA" Excel dosyasından (.xlsm) verileri okur ve veritabanına aktarır:
 *  - Malzemeler ve aylık fiyatları (MALZEME FİYATLARI)
 *  - Ürünler, porsiyon gramı, içerik/tür ve besin değerleri (8 adet "-BESİN DEĞERLERİ" sayfası)
 *  - Reçeteler -> "Temel" kütüphane (REÇETELER)
 *  - Menü tanımları (ÖNDEĞERLER) ve kayıtlı günlük planlar (1 vt … 25 vt)
 *
 * Tekrar çalıştırılabilir: aynı adlı kayıtlar güncellenir, Temel kütüphanedeki reçeteler yenilenir.
 */

export const TEMEL_LIBRARY = "Temel";

const CATEGORIES = [
  { name: "ANA YEMEK", group: "TABLDOT", sheet: "ANA-BESİN DEĞERLERİ" },
  { name: "YARDIMCI YEMEK", group: "TABLDOT", sheet: "YARDIMCI-BESİN DEĞERLERİ" },
  { name: "ÇORBA", group: "TABLDOT", sheet: "ÇORBA-BESİN DEĞERLERİ" },
  { name: "TATLI", group: "TABLDOT", sheet: "TATLI-BESİN DEĞERLERİ" },
  { name: "5. ÇEŞİT", group: "TABLDOT", sheet: "5.-BESİN DEĞERLERİ" },
  { name: "KAHVALTI", group: "KAHVALTI", sheet: "KAHVALTI-BESİN DEĞERLERİ" },
  { name: "KUMANYA", group: "KUMANYA", sheet: "KUMANYA-BESİN DEĞERLERİ" },
  { name: "PASTANE", group: "PASTANE", sheet: "PASTANE-BESİN DEĞERLERİ" },
];
const TABLDOT = CATEGORIES.slice(0, 5).map((c) => c.name);

type Row = { n: number; v: unknown[] }; // v: 0 tabanlı hücre değerleri (A=0)

function cellValue(c: unknown): unknown {
  if (c === null || c === undefined) return null;
  if (typeof c === "object" && !(c instanceof Date)) {
    const o = c as Record<string, unknown>;
    if ("error" in o) return null;
    if ("result" in o) return cellValue(o.result);
    if ("richText" in o && Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((t) => t.text).join("");
    if ("text" in o) return o.text;
    if ("formula" in o || "sharedFormula" in o) return null;
  }
  return c;
}

const isBlankName = (s: string) => !s || s.startsWith("ZZZZZ") || s.startsWith("#") || /^BOŞ \d+$/.test(s) || s === "0";

async function readSheets(buffer: Buffer, wanted: (name: string) => boolean): Promise<Map<string, Row[]>> {
  const out = new Map<string, Row[]>();
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from(buffer), {
    sharedStrings: "cache",
    worksheets: "emit",
    styles: "ignore",
    hyperlinks: "ignore",
    entries: "ignore",
  } as ConstructorParameters<typeof ExcelJS.stream.xlsx.WorkbookReader>[1]);
  for await (const ws of reader as unknown as AsyncIterable<AsyncIterable<{ number: number; values: unknown[] }> & { name: string }>) {
    const name = ws.name;
    if (!wanted(name)) {
      for await (const _row of ws) void _row; // atla
      continue;
    }
    const rows: Row[] = [];
    for await (const row of ws) {
      const vals = Array.isArray(row.values) ? row.values.slice(1).map(cellValue) : [];
      rows.push({ n: row.number, v: vals });
    }
    out.set(name, rows);
  }
  return out;
}

export type ParsedWorkbook = Awaited<ReturnType<typeof parseWorkbook>>;

export async function parseWorkbook(buffer: Buffer) {
  const vtRe = /^(\d+) vt$/;
  const needed = new Set(["MALZEME FİYATLARI", "REÇETELER", "ÖNDEĞERLER", ...CATEGORIES.map((c) => c.sheet)]);
  const sheets = await readSheets(buffer, (n) => needed.has(n) || vtRe.test(n));
  if (!sheets.has("REÇETELER") || !sheets.has("MALZEME FİYATLARI")) {
    throw new Error("Bu dosyada REÇETELER ve MALZEME FİYATLARI sayfaları bulunamadı. Doğru Excel dosyasını seçtiğinizden emin olun.");
  }

  // --- Malzemeler ve aylık fiyatlar
  const matRows = sheets.get("MALZEME FİYATLARI")!;
  const header = matRows.find((r) => r.n === 4)?.v ?? [];
  const monthCols: { col: number; date: Date }[] = [];
  for (let c = 9; c <= 23; c++) {
    const d = parseDate(header[c]);
    if (d) monthCols.push({ col: c, date: d });
  }
  const materials = new Map<string, { name: string; category: string | null; unit: string; prices: { date: Date; price: number }[] }>();
  for (const r of matRows) {
    if (r.n < 5) continue;
    const name = cleanName(r.v[6]);
    if (isBlankName(name)) continue;
    const qty = parseNumber(r.v[7]) || 1;
    const prices: { date: Date; price: number }[] = [];
    for (const m of monthCols) {
      const p = parseNumber(r.v[m.col]);
      if (p && p > 0) prices.push({ date: m.date, price: p / qty });
    }
    materials.set(nameKey(name), { name, category: cleanName(r.v[5]) || null, unit: cleanName(r.v[8]) || "KİLOGRAM", prices });
  }

  // --- Ürünler (besin değeri sayfaları)
  type P = {
    name: string;
    category: string;
    portionGram: number | null;
    content: string | null;
    type: string | null;
    energy: number | null;
    protein: number | null;
    fat: number | null;
    carb: number | null;
  };
  const products = new Map<string, P>();
  for (const cat of CATEGORIES) {
    for (const r of sheets.get(cat.sheet) ?? []) {
      if (r.n < 5) continue;
      const name = cleanName(r.v[2]);
      if (isBlankName(name) || products.has(nameKey(name))) continue;
      const type = cat.group === "TABLDOT" ? cleanName(r.v[5]) : "";
      const content = cleanName(r.v[4]);
      products.set(nameKey(name), {
        name,
        category: cat.name,
        portionGram: parseNumber(r.v[3]),
        content: content && !isBlankName(content) ? content : null,
        type: type && !isBlankName(type) ? type : null,
        energy: parseNumber(r.v[6]),
        protein: parseNumber(r.v[7]),
        fat: parseNumber(r.v[8]),
        carb: parseNumber(r.v[9]),
      });
    }
  }

  // --- Reçeteler
  const recipes = new Map<string, { product: string; category: string; lines: { material: string; unit: string; quantity: number }[] }>();
  for (const r of sheets.get("REÇETELER")!) {
    if (r.n < 5) continue;
    const product = cleanName(r.v[7]);
    const material = cleanName(r.v[8]);
    const qty = parseNumber(r.v[9]);
    if (isBlankName(product) || isBlankName(material) || qty === null) continue;
    const key = nameKey(product);
    let rec = recipes.get(key);
    if (!rec) recipes.set(key, (rec = { product, category: cleanName(r.v[6]), lines: [] }));
    rec.lines.push({ material, unit: cleanName(r.v[10]) || "KİLOGRAM", quantity: qty });
  }

  // --- Menü tanımları (ÖNDEĞERLER F16:AG40)
  const menus: { no: number; kind: string; meal: string | null; institution: string; listName: string | null; slotCount: number }[] = [];
  for (const r of sheets.get("ÖNDEĞERLER") ?? []) {
    if (r.n < 16 || r.n > 40) continue;
    const no = parseNumber(r.v[5]);
    const institution = cleanName(r.v[8]);
    if (!no || isBlankName(institution)) continue;
    menus.push({
      no,
      kind: cleanName(r.v[6]) || "YEMEK",
      meal: cleanName(r.v[7]) || null,
      institution,
      listName: cleanName(r.v[10]) || null,
      slotCount: parseNumber(r.v[12]) || 5,
    });
  }

  // --- Kayıtlı planlar (vt sayfaları)
  const plans = new Map<number, { date: Date; count: number; dishes: (string | null)[] }[]>();
  for (const [sheet, rows] of sheets) {
    const m = sheet.match(vtRe);
    if (!m) continue;
    const no = Number(m[1]);
    const tabldot = no <= 10;
    const [dateCol, countCol, firstDish, dishCount] = tabldot ? [1, 3, 4, 5] : [2, 4, 5, 10];
    const days: { date: Date; count: number; dishes: (string | null)[] }[] = [];
    for (const r of rows) {
      const date = parseDate(r.v[dateCol]);
      if (!date || date.getUTCFullYear() < 2000) continue;
      const count = Math.max(0, Math.round(parseNumber(r.v[countCol]) ?? 0));
      const dishes: (string | null)[] = [];
      for (let i = 0; i < dishCount; i++) {
        const d = cleanName(r.v[firstDish + i]);
        dishes.push(isBlankName(d) ? null : d);
      }
      if (count === 0 && dishes.every((d) => d === null)) continue;
      days.push({ date, count, dishes });
    }
    plans.set(no, days);
  }

  return { materials, products, recipes, menus, plans };
}

export type ImportReport = {
  materials: number;
  prices: number;
  products: number;
  recipes: number;
  menus: number;
  menuDays: number;
  createdFromRecipesOnly: string[];
  createdFromPlansOnly: string[];
  createdMaterialsFromRecipes: string[];
};

export async function importWorkbook(buffer: Buffer): Promise<ImportReport> {
  const data = await parseWorkbook(buffer);
  const report: ImportReport = {
    materials: 0,
    prices: 0,
    products: 0,
    recipes: 0,
    menus: 0,
    menuDays: 0,
    createdFromRecipesOnly: [],
    createdFromPlansOnly: [],
    createdMaterialsFromRecipes: [],
  };

  // Kategoriler
  const catId = new Map<string, number>();
  for (const [i, c] of CATEGORIES.entries()) {
    const row = await db.category.upsert({
      where: { name: c.name },
      update: {},
      create: { name: c.name, group: c.group, sort: i + 1 },
    });
    catId.set(c.name, row.id);
  }
  const categoryFor = (name: string | null | undefined) => (name && catId.get(nameKey(name))) || catId.get("ANA YEMEK")!;

  // Malzemeler
  const matId = new Map<string, number>();
  const existingMaterials = new Map((await db.material.findMany()).map((m) => [nameKey(m.name), m]));
  for (const [key, m] of data.materials) {
    const existing = existingMaterials.get(key);
    const row = existing
      ? await db.material.update({ where: { id: existing.id }, data: { category: existing.category ?? m.category } })
      : await db.material.create({ data: { name: m.name, category: m.category, unit: m.unit } });
    matId.set(key, row.id);
    report.materials++;
    for (const p of m.prices) {
      await db.materialPrice.upsert({
        where: { materialId_date: { materialId: row.id, date: p.date } },
        update: { unitPrice: p.price, rawPrice: p.price, rawUnit: m.unit, source: "EXCEL" },
        create: { materialId: row.id, date: p.date, unitPrice: p.price, rawPrice: p.price, rawUnit: m.unit, source: "EXCEL" },
      });
      report.prices++;
    }
  }
  // Reçetede geçip malzeme listesinde olmayanlar
  for (const rec of data.recipes.values()) {
    for (const l of rec.lines) {
      const key = nameKey(l.material);
      if (matId.has(key)) continue;
      const row = existingMaterials.get(key) ?? (await db.material.create({ data: { name: l.material, unit: l.unit } }));
      matId.set(key, row.id);
      report.createdMaterialsFromRecipes.push(l.material);
    }
  }

  // İçerik etiketleri ve türler
  const tagId = new Map<string, number>();
  const typeId = new Map<string, number>();
  for (const p of data.products.values()) {
    if (p.content && !tagId.has(nameKey(p.content))) {
      const t = await db.contentTag.upsert({ where: { name: p.content }, update: {}, create: { name: p.content } });
      tagId.set(nameKey(p.content), t.id);
    }
    if (p.type) {
      const cid = categoryFor(p.category);
      const k = `${cid}|${nameKey(p.type)}`;
      if (!typeId.has(k)) {
        const t = await db.productType.upsert({
          where: { categoryId_name: { categoryId: cid, name: p.type } },
          update: {},
          create: { categoryId: cid, name: p.type },
        });
        typeId.set(k, t.id);
      }
    }
  }

  // Ürünler
  const prodId = new Map<string, number>();
  const existingProducts = new Map((await db.product.findMany()).map((p) => [nameKey(p.name), p]));
  const upsertProduct = async (name: string, categoryId: number, extra: { productTypeId?: number | null; tagIds?: number[] } = {}) => {
    const existing = existingProducts.get(nameKey(name));
    if (existing) {
      if (extra.productTypeId || extra.tagIds?.length) {
        await db.product.update({
          where: { id: existing.id },
          data: {
            productTypeId: existing.productTypeId ?? extra.productTypeId ?? undefined,
            contentTags: extra.tagIds?.length ? { connect: extra.tagIds.map((id) => ({ id })) } : undefined,
          },
        });
      }
      return existing.id;
    }
    const row = await db.product
      .create({
        data: {
          name,
          categoryId,
          productTypeId: extra.productTypeId ?? null,
          contentTags: extra.tagIds?.length ? { connect: extra.tagIds.map((id) => ({ id })) } : undefined,
        },
      })
      .catch((e) => {
        throw new Error(`"${name}" ürünü eklenemedi: ${e instanceof Error ? e.message.split("\n").pop() : e}`);
      });
    existingProducts.set(nameKey(name), row);
    return row.id;
  };
  for (const [key, p] of data.products) {
    const cid = categoryFor(p.category);
    const id = await upsertProduct(p.name, cid, {
      productTypeId: p.type ? typeId.get(`${cid}|${nameKey(p.type)}`) : null,
      tagIds: p.content ? [tagId.get(nameKey(p.content))!] : [],
    });
    prodId.set(key, id);
    report.products++;
  }

  // Temel kütüphane ve reçeteler
  const lib =
    (await db.recipeLibrary.findUnique({ where: { name: TEMEL_LIBRARY } })) ??
    (await db.recipeLibrary.create({ data: { name: TEMEL_LIBRARY, note: "Excel dosyasından aktarılan ortak reçeteler" } }));
  for (const [key, rec] of data.recipes) {
    let pid = prodId.get(key);
    if (!pid) {
      pid = await upsertProduct(rec.product, categoryFor(rec.category));
      prodId.set(key, pid);
      report.createdFromRecipesOnly.push(rec.product);
    }
    const info = data.products.get(key);
    const recipeData = {
      portionGram: info?.portionGram ?? null,
      energy: info?.energy ?? null,
      protein: info?.protein ?? null,
      fat: info?.fat ?? null,
      carb: info?.carb ?? null,
    };
    const recipe = await db.recipe.upsert({
      where: { productId_libraryId: { productId: pid, libraryId: lib.id } },
      update: recipeData,
      create: { productId: pid, libraryId: lib.id, ...recipeData },
    });
    await db.recipeLine.deleteMany({ where: { recipeId: recipe.id } });
    await db.recipeLine.createMany({
      data: rec.lines.map((l, i) => ({ recipeId: recipe.id, materialId: matId.get(nameKey(l.material))!, quantity: l.quantity, sort: i })),
    });
    report.recipes++;
  }
  // Reçetesi olmayan ama besin değeri girilmiş ürünler için de Temel'de boş reçete aç (porsiyon/besin bilgisi kaybolmasın)
  for (const [key, p] of data.products) {
    if (data.recipes.has(key)) continue;
    if (p.portionGram === null && p.energy === null) continue;
    const pid = prodId.get(key)!;
    const exists = await db.recipe.findUnique({ where: { productId_libraryId: { productId: pid, libraryId: lib.id } } });
    if (!exists) {
      await db.recipe.create({
        data: { productId: pid, libraryId: lib.id, portionGram: p.portionGram, energy: p.energy, protein: p.protein, fat: p.fat, carb: p.carb },
      });
    }
  }

  // Menüler
  for (const m of data.menus) {
    let name = m.institution;
    const clash = await db.menu.findUnique({ where: { name } });
    if (clash && clash.sort !== m.no) name = `${m.institution} (${m.no})`;
    const tabldot = m.no <= 10;
    const menu = await db.menu.upsert({
      where: { name },
      update: { listName: m.listName, meal: m.meal },
      create: {
        name,
        institution: m.institution,
        meal: m.meal,
        listName: m.listName,
        libraryId: lib.id,
        sort: m.no,
      },
    });
    report.menus++;

    let slots = await db.menuSlot.findMany({ where: { menuId: menu.id }, orderBy: { sort: "asc" } });
    if (slots.length === 0) {
      const defs = tabldot
        ? TABLDOT.map((c) => ({ label: c, categoryId: catId.get(c)! }))
        : Array.from({ length: Math.min(10, Math.max(1, m.slotCount)) }, (_, i) => ({
            label: `ÇEŞİT ${i + 1}`,
            categoryId: catId.get(nameKey(m.kind)) ?? null,
          }));
      // planlarda daha fazla çeşit doluysa slot sayısını artır
      const plan = data.plans.get(m.no) ?? [];
      const maxUsed = plan.reduce((mx, d) => Math.max(mx, d.dishes.findLastIndex((x) => x !== null) + 1), 0);
      while (!tabldot && defs.length < maxUsed) defs.push({ label: `ÇEŞİT ${defs.length + 1}`, categoryId: catId.get(nameKey(m.kind)) ?? null });
      await db.menuSlot.createMany({ data: defs.map((d, i) => ({ menuId: menu.id, sort: i + 1, ...d })) });
      slots = await db.menuSlot.findMany({ where: { menuId: menu.id }, orderBy: { sort: "asc" } });
    }

    // Kayıtlı günlük planlar
    for (const day of data.plans.get(m.no) ?? []) {
      const md = await db.menuDay.upsert({
        where: { menuId_date: { menuId: menu.id, date: day.date } },
        update: { estimatedCount: day.count },
        create: { menuId: menu.id, date: day.date, estimatedCount: day.count },
      });
      for (const [i, dish] of day.dishes.entries()) {
        const slot = slots[i];
        if (!dish || !slot) continue;
        let pid = prodId.get(nameKey(dish));
        if (!pid) {
          pid = await upsertProduct(dish, slot.categoryId ?? categoryFor(m.kind));
          prodId.set(nameKey(dish), pid);
          report.createdFromPlansOnly.push(dish);
        }
        await db.menuDayItem.upsert({
          where: { menuDayId_slotId: { menuDayId: md.id, slotId: slot.id } },
          update: { productId: pid },
          create: { menuDayId: md.id, slotId: slot.id, productId: pid },
        });
      }
      report.menuDays++;
    }
  }

  return report;
}
