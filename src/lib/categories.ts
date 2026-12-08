/** Standart ürün kategorileri (Excel dosyasındaki besin değerleri sayfalarıyla eşleşir). */
export const CATEGORIES = [
  { name: "ANA YEMEK", group: "TABLDOT", sheet: "ANA-BESİN DEĞERLERİ" },
  { name: "YARDIMCI YEMEK", group: "TABLDOT", sheet: "YARDIMCI-BESİN DEĞERLERİ" },
  { name: "ÇORBA", group: "TABLDOT", sheet: "ÇORBA-BESİN DEĞERLERİ" },
  { name: "TATLI", group: "TABLDOT", sheet: "TATLI-BESİN DEĞERLERİ" },
  { name: "5. ÇEŞİT", group: "TABLDOT", sheet: "5.-BESİN DEĞERLERİ" },
  { name: "KAHVALTI", group: "KAHVALTI", sheet: "KAHVALTI-BESİN DEĞERLERİ" },
  { name: "KUMANYA", group: "KUMANYA", sheet: "KUMANYA-BESİN DEĞERLERİ" },
  { name: "PASTANE", group: "PASTANE", sheet: "PASTANE-BESİN DEĞERLERİ" },
];

export const CATEGORY_GROUPS = ["TABLDOT", "KAHVALTI", "KUMANYA", "PASTANE"] as const;
