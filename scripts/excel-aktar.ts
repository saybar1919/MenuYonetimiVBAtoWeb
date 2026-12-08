/**
 * Komut satırından Excel aktarımı:
 *   npm run excel-aktar -- "C:\\yol\\MENÜ HAZIRLAMA 2023.xlsm"
 * (Aynı işlem uygulamada Ayarlar > Excel'den aktar ekranından da yapılabilir.)
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { importWorkbook } from "../src/lib/excel-import";

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Kullanım: npm run excel-aktar -- <dosya.xlsm>");
    process.exit(1);
  }
  const started = Date.now();
  const report = await importWorkbook(await readFile(file));
  console.log(JSON.stringify(report, null, 2));
  console.log(`Tamamlandı (${((Date.now() - started) / 1000).toFixed(1)} sn)`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
