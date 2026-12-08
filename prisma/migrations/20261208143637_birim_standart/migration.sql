-- Birim yazımlarını standart listeye çevir (KG → KİLOGRAM, PRS → PORSİYON ...)
UPDATE "Material" SET "unit" = 'KİLOGRAM' WHERE upper("unit") IN ('KG', 'KGM', 'KİLO', 'KILO', 'KILOGRAM');
UPDATE "Material" SET "unit" = 'GRAM' WHERE upper("unit") IN ('GR', 'G');
UPDATE "Material" SET "unit" = 'LİTRE' WHERE upper("unit") IN ('LT', 'L', 'LITRE');
UPDATE "Material" SET "unit" = 'ADET' WHERE upper("unit") IN ('AD', 'ADT');
UPDATE "Material" SET "unit" = 'PAKET' WHERE upper("unit") = 'PKT';
UPDATE "Material" SET "unit" = 'KOLİ' WHERE upper("unit") IN ('KL', 'KOLI');
UPDATE "Material" SET "unit" = 'PORSİYON' WHERE upper("unit") IN ('PRS', 'PORSIYON');
