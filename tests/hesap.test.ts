import { test } from "node:test";
import assert from "node:assert/strict";
import { priceAt, portionCost, summarize, type PriceBook } from "../src/lib/cost";
import { parseDate, parseNumber } from "../src/lib/text";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

test("fiyat: o güne kadarki son alış fiyatı kullanılır", () => {
  const book: PriceBook = new Map([
    [1, [
      { t: d("2023-01-10").getTime(), price: 10 },
      { t: d("2023-03-01").getTime(), price: 12 },
    ]],
  ]);
  assert.equal(priceAt(book, 1, d("2023-01-09")), null);
  assert.equal(priceAt(book, 1, d("2023-01-10")), 10);
  assert.equal(priceAt(book, 1, d("2023-02-28")), 10);
  assert.equal(priceAt(book, 1, d("2023-03-01")), 12);
  assert.equal(priceAt(book, 1, d("2024-01-01")), 12);
  assert.equal(priceAt(book, 2, d("2024-01-01")), null);
});

test("porsiyon maliyeti = Σ miktar × fiyat; fiyatsız malzeme listelenir", () => {
  const book: PriceBook = new Map([[1, [{ t: d("2023-01-01").getTime(), price: 200 }]]]);
  const r = portionCost(
    { lines: [
      { materialId: 1, materialName: "DANA ET", quantity: 0.12 },
      { materialId: 2, materialName: "TUZ", quantity: 0.001 },
    ] },
    d("2023-05-01"),
    book,
  );
  assert.equal(r.cost.toFixed(2), "24.00");
  assert.deepEqual(r.missing, ["TUZ"]);
});

test("menü özeti: toplam maliyet, toplam porsiyon, ortalama porsiyon maliyeti", () => {
  // 1. gün: 100 kişi × 30 TL ; 2. gün: 300 kişi × 50 TL
  const s = summarize([
    { count: 100, portionCostSum: 30 },
    { count: 300, portionCostSum: 50 },
  ]);
  assert.equal(s.totalCost, 18000);
  assert.equal(s.totalPortions, 400);
  assert.equal(s.avgPortionCost, 45);
});

test("Türkçe sayı ve tarih biçimleri okunur", () => {
  assert.equal(parseNumber("1.234,50"), 1234.5);
  assert.equal(parseNumber("12,5"), 12.5);
  assert.equal(parseNumber("₺ 7,25"), 7.25);
  assert.equal(parseDate("15.06.2023")?.toISOString().slice(0, 10), "2023-06-15");
  assert.equal(parseDate(45000)?.toISOString().slice(0, 10), "2023-03-15");
});

import { effectiveAllocation } from "../src/lib/production";

test("sarf dağıtımı: elle dağıtılmayan fark reçete paylarına göre orantılı dağılır", () => {
  // pilav 150 kg, çorba 30 kg planlandı; depodan 185 kg çıktı
  const r = effectiveAllocation(
    [
      { key: "pilav", planned: 150, allocated: null },
      { key: "corba", planned: 30, allocated: null },
    ],
    185,
  );
  assert.equal(r.byKey.get("pilav")!.toFixed(2), "154.17");
  assert.equal(r.byKey.get("corba")!.toFixed(2), "30.83");
  assert.ok(Math.abs(r.unallocated) < 1e-9);
});

test("sarf dağıtımı: elle girilen miktarlar geçerlidir, kalan dağıtılmamış görünür", () => {
  const r = effectiveAllocation(
    [
      { key: "pilav", planned: 150, allocated: 155 },
      { key: "corba", planned: 30, allocated: null },
    ],
    185,
  );
  assert.equal(r.byKey.get("pilav"), 155);
  assert.equal(r.byKey.get("corba"), 0);
  assert.equal(r.unallocated, 30);
  assert.equal(r.manual, true);
});
