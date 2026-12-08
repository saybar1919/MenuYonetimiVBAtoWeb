# Menü Yönetimi (web)

Catering için menü planlama, reçete ve maliyet uygulaması. "MENÜ HAZIRLAMA 2023.xlsm" Excel dosyasının web'e taşınmış hali.

## İlk sürümde neler var?

| Ekran | Ne işe yarar |
| --- | --- |
| **Menüler ve planlama** | Her kurum/öğün bir menü. Ay ay tablo: günler × çeşitler. Her gün tahmini üretim sayısı ve yemekler seçilir; değişiklikler otomatik kaydedilir. Günlük porsiyon maliyeti, günlük toplam maliyet ve enerji canlı hesaplanır. Üstte menünün toplam maliyeti, toplam porsiyonu ve ortalama porsiyon maliyeti görünür. |
| **Ürünler (yemekler)** | Menüde görünen ortak yemek adları; kategori, tür, içerik etiketleri. Yeni yemek, var olan herhangi bir reçete kopyalanarak oluşturulabilir. |
| **Kategori ve türler** | Yemek kategorileri (tek düğmeyle standart kategoriler), her kategorinin rotasyon türleri ve içerik etiketleri tanımlanır. |
| **Reçete kitapları** | Her kitap (örn. "BP standart", "DSİ İhale eki") kendi yemeklerini ve reçetelerini tutar. Yeni kitap boş açılabilir ya da başka bir kitabın tüm reçeteleri kopyalanarak başlatılır; kitap sayfasından yemek eklenir (başka kitaptaki reçeteyi kopyalayarak ya da boş). Menü açılırken hangi kitapla hazırlanacağı seçilir; aynı menü farklı kitapla farklı ihraciye ve maliyet verir. İsteğe bağlı olarak bir kitap üst kitaba bağlanabilir (eksik reçeteler oradan alınır). Kullanan menüsü olmayan kitap silinebilir. |
| **Reçete düzenleyici** | Porsiyon başı malzeme miktarları, porsiyon gramı, 100 g besin değerleri; bugünkü fiyatlarla canlı porsiyon maliyeti. Başka kitaba kopyalama. |
| **Malzeme kartları** | Kart: **malzeme kodu (Logo stok kodu, zorunlu ve tekil)**, ad, birim (sabit listeden), alış birimi ve çevrim çarpanı (örn. 1 KOLİ = 12 KİLOGRAM), fiyat geçmişi. Kart listesi Excel'e aktarılıp (kod doldurma, ad/birim düzeltme, yeni kart) geri yüklenebilir. |
| **Kod ile eşleştirme** | Fiyat, giriş, ilk mevcut ve sayım farkı dosyaları yalnız malzeme koduna göre eşleşir; ada göre tahmin yapılmaz, kart kendiliğinden açılmaz. Eşleşmeyen satır bir kez karta bağlanır ya da yeni kart açılır; bağlantı hatırlanır. |
| **Fiyat aktarımı** | Logo'dan alınan son alış fiyatı raporu (Excel/CSV) yüklenir, malzeme koduyla eşleştirilir. Eşleşmeyen kodlar ekranda karta bağlanabilir. |
| **Üretim emirleri** | Bir günün (örn. yarının) menülerinden üretim emri açılır; menüdeki tahmini sayı yerine gerçek üretim sayısı girilir (menü bazında ya da yemek bazında). Emir onaylanınca reçetelerden hammadde listesi hesaplanıp depo çekme listesi olarak sabitlenir; mutfak üretim listesi ve depo teslim listesi yazdırılır. Gün sonunda depodan gerçekten çıkan miktarlar (listede olmayan ek malzemeler dahil) girilip maliyet kesinleştirilir: planlanan ve fiili maliyet, fark ve kişi başı maliyet görünür. **Sarf dağıtımı** ekranında satırlarda malzemeler, sütunlarda yemekler, kesişimde reçeteden gelen miktar; sağda reçeteler toplamı, reel alınan ve fark. Operatör farkı yemeklere dağıtıp sıfırlar (satır/tümü için orantılı dağıt düğmesi var; dağıtılmayan satırlar orantılı sayılır). Altta yemek bazında reçete ve fiili porsiyon maliyeti. |
| **Depo: malzeme girişi** | Logo'dan hazırlanan pivot tablo (Malzeme Kodu, Miktar, Birim Fiyat, Tutar; KDV hariç) yüklenir, önizlemede eşleşmeyen satırlar düzeltilip kaydedilir; elle satır da eklenebilir. İstenirse birim fiyatlar son alış fiyatı olarak fiyat listesine işlenir (aynı gün birden fazla alışta ağırlıklı ortalama). Alış birimi (örn. KOLİ) reçete birimine çevrilir. |
| **Depo: stok durumu** | Seçilen tarih itibarıyla: ilk mevcut (son sayım; sayım gününün gün sonu stoğu, örn. açılıştan önceki günün gün sonu) + girişler − kesinleşmiş üretim emirlerindeki fiili sarflar ± sayım farkları; stok değeri ve eksiye düşen malzemeler. |
| **Depo: sayım farkı** | Malzeme adı, sistemdeki miktar, birim, birim fiyat, Artacak ve Azalacak sütunları. Kaydedince artacak miktarlar stoğa eklenir, azalacaklar düşülür. Değerler Excel/CSV dosyasından da tabloya doldurulabilir; fiş silinirse etkisi geri alınır. |
| **Depo: stok ekstresi** | Seçilen malzemenin sayım, giriş, üretim sarfı ve sayım farkı hareketleri tarih sırasıyla, her satırda kalan miktarla; sayfalı, her sayfada devreden ve devreden bakiye. |
| **Depo ilk mevcut** | Depo ve sayım tarihi seçilip her malzemenin gün sonu miktarı girilir (sistemin açılışından bir önceki günün gün sonu sayımı). Tek tek ya da Excel/CSV dosyasından (Stok Kodu + Miktar) toplu yüklenir; o tarihteki son alış fiyatıyla toplam değer gösterilir. Birden fazla depo tanımlanabilir. |
| **Excel'den aktar** | Mevcut .xlsm dosyasından malzeme, fiyat, ürün, reçete, menü ve kayıtlı planları tek seferde aktarır. |

## Hesap kuralları

- **Birim fiyat:** malzemenin o güne kadarki (o gün dahil) en son alış fiyatı. Net fiyat, KDV hariç, iskontolar düşülmüş.
- **Porsiyon maliyeti:** Σ (reçetedeki porsiyon başı miktar × birim fiyat).
- **Reçete seçimi:** ürünün reçetesi menünün reçete kitabından alınır (kitap bir üst kitaba bağlıysa eksikler oradan).
- **Günlük maliyet:** günün çeşitlerinin porsiyon maliyetleri toplamı × tahmini üretim sayısı.
- **Menü toplam maliyeti:** günlük maliyetlerin toplamı. **Toplam porsiyon:** günlük tahmini üretim sayılarının toplamı.
- **Ortalama porsiyon maliyeti:** toplam maliyet ÷ toplam porsiyon.
- **Birim çevrimi:** malzeme kartında alış birimi tanımlıysa, fiyat dosyasındaki birim bu alış birimi olduğunda (ya da dosyada birim sütunu yoksa) fiyat çarpana bölünerek reçete birimine çevrilir.

## Denemek için internete kurma (Render, ücretsiz)

1. https://render.com/deploy?repo=https://github.com/saybar1919/menuyonetimivbatoweb adresini açın ve GitHub hesabınızla giriş yapın.
2. İstenen **APP_PASSWORD** kutusuna uygulamaya giriş şifrenizi yazıp **Apply / Deploy** düğmesine basın.
3. Kurulum bitince (5–10 dk) `menu-yonetimi` servisinin sayfasındaki `https://menu-yonetimi-….onrender.com` adresini açın, şifrenizle girin.
4. **Excel'den aktar** ekranından MENÜ HAZIRLAMA dosyanızı yükleyin.

Ücretsiz planda uygulama bir süre kullanılmayınca uyur; ilk açılış yaklaşık 1 dakika sürebilir. Ücretsiz veritabanı süreli olduğundan bu kurulum yalnız deneme içindir.

## Bilgisayarda çalıştırma (geliştirici için)

Gerekenler: Node.js 20+ ve PostgreSQL 14+.

```bash
npm install
cp .env.example .env          # DATABASE_URL ve APP_PASSWORD değerlerini düzenleyin
npm run db:migrate            # tabloları oluşturur
npm run build && npm start    # http://localhost:3000
```

Geliştirme sırasında `npm run dev` kullanılabilir.

Excel verilerini aktarmak için uygulamada **Excel'den aktar** ekranını kullanın ya da komut satırından:

```bash
npm run excel-aktar -- "MENÜ HAZIRLAMA 2023.xlsm"
```

Testler: `npm test` (maliyet hesabı kuralları).

### Ortam değişkenleri

| Değişken | Açıklama |
| --- | --- |
| `DATABASE_URL` | PostgreSQL bağlantı adresi |
| `APP_PASSWORD` | Uygulamaya giriş şifresi. Boş bırakılırsa giriş istenmez (yalnız kendi bilgisayarınızda deneme için). |

## Teknik yapı

- Next.js 16 (App Router, Server Actions), React 19, Tailwind CSS 4
- PostgreSQL + Prisma 7 (`prisma/schema.prisma`)
- Excel okuma: exceljs
- Hesaplar: `src/lib/cost.ts`, `src/lib/plan.ts`; aktarımlar: `src/lib/excel-import.ts`, `src/lib/price-import.ts`

## Sonraki adımlar

- Logo Tiger köprü servisi: Logo ağında çalışıp son alış fiyatlarını otomatik gönderen küçük servis (dosya aktarımının yerine).
- Menü kuralları: şablon/rotasyon, uyumsuzluk, "dün verildi" ve içerik tekrar uyarıları, besin hedefleri.
- Raporlar: basılı yemek listesi, menü analizi, hammadde ihtiyaç raporu.
- Kullanıcılar, roller ve değişiklik geçmişi; reçete sürümleri.
