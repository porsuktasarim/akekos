# AKEKOS

**Arama Kurtarma Ekipman Kontrol ve Operasyon Sistemi** — Tarım ve Orman Bakanlığı arama kurtarma ekiplerinin (AKE) ekipman envanterini, bakımını ve ileride personel ile operasyon takibini yönetmek için geliştirilen web uygulaması. Uyum hedefi: INSARAG (BM) ve AFAD akreditasyon/raporlama standartları.

Canlı: aramakurtarma.istanbul (geliştirme aşaması; yalnız kullanıcı adıyla giriş, yetkilendirme henüz yok).

## Yığın

Node.js 20+ · Express · EJS · MongoDB (Mongoose) · Bootstrap 5.3 · Docker (uygulama + mongo, supervisord) · Coolify ile dağıtım.

## Çalıştırma

```bash
# docker-compose.yml içindeki MONGO_URI ve SESSION_SECRET değerlerini ortamınıza göre değiştirin
docker compose up -d --build
```

Yerelde: `npm install && npm start` (MONGO_URI verilmezse `mongodb://127.0.0.1:27017/akekos`). Açılışta Bakanlık kaydı ve seed'ler (10 ana kategori, AFAD/INSARAG ekipman tipleri) idempotent yüklenir.

## Modüller (mevcut)

| Modül | Açıklama |
|---|---|
| Organizasyon | Bakanlık → (genel müdürlük / il müdürlükleri / enstitü) → (il / bölge / enstitü) → AKE → alt birim ağacı; slug otomatik (AKE: `[plaka][sıra]00`). Her birimin tam adı, kısa adı ve isteğe bağlı antet adı vardır; logo yüklenebilir (Kurumsal Kimlik Kılavuzu'na göre: en az 30 mm, güvenli alan, oran/renk değişmez) |
| Ayarlar › Birim Türleri | Hiyerarşi türleri (`BirimTuru`): ad, son ek (resmî adın sonuna eklenir, ör. "İl Tarım ve Orman Müdürlüğü"), ekleyen kişiye uyarı, bağlanabileceği üst türler (isteğe bağlı). Organizasyon formu, Excel aktarımı ve künye anteti buna göre çalışır |
| Ekipman Tipleri | Ana kategori → tip; sistem kodu (`slug`), özellik şablonu, bakım periyodu |
| Ekipman Envanteri | Demirbaş kaydı: barkod (`<birim slug>-XXXXX`, ön ek kayıt anındaki birimin slug'ıdır ve devirde değişmez; açılışta eski biçimli barkodlar otomatik çevrilir), NFC/RFID, durum, INSARAG listesi, fiyat |
| Edinme ve TKYS | Edinme şekli, fatura (KDV dahil fiyat), **TİF no/tarihi, sicil no, teslim alan, zimmet** |
| QR, etiket ve fotoğraf | Detay sayfasında barkod/NFC/RFID kopyalama, sunucu üretimli QR (SVG indirme), NFC/RFID etiketine yazılacak adres (`/e/<barkod>`; barkod, NFC kimliği veya RFID EPC ile ekipman sayfasına yönlendirir), tek ve toplu etiket yazdırma (liste süzgeçleriyle); ekipman fotoğrafları (ilk yüklenen ana görsel olur, düzenleme sayfasından değiştirilir; listede küçük resim olarak görünür) ve belgeleri (kullanım kılavuzu, yönerge, kitapçık; PDF/Office/ODT/TXT/görsel, en çok 25 MB) düzenleme sayfasının altından yüklenir/kaldırılır, detay sayfasında görüntülenir; kimlik doğrulamalı erişim, kaldırma = pasife alma |
| Kur çevrimi | Fiyat TL/EUR/USD olarak, fatura (yoksa edinme) tarihindeki TCMB döviz alış kuruyla hesaplanır; hafta sonu/tatilde önceki yayın gününe gidilir. Ekipman listesindeki *Kurları Hesapla* düğmesi eski kayıtları toplu hesaplar |
| Bakım takibi | Ekipman sayfasından bakım açılır (periyodik bakım, kalibrasyon, onarım, kontrol); ekipman "Bakımda" olur, kapatılınca önceki durumuna döner (sonuç "uygun değil" ise Bakımda kalır). Rapor/sertifika eklenebilir. Periyodik bakım ve kalibrasyon kapanınca son/sonraki bakım tarihi tipin periyoduna göre güncellenir. Panoda bakımı geçen / 30 gün içinde gelen / bakımda sayaçları, listede süzgeç ve uyarı simgesi. Geçmiş kayıtlar toplu aktarımla (bakimKayitlari) yüklenip dışa aktarılır; silme yok, iptal/pasife alma |
| Depolar ve iç birimler | Depo (bir AKE/alt birime bağlı) > bölüm/raf > kutu/konteyner/çanta/set/araç ağacı tek koleksiyonda (`Konum`). Kutu/konteyner/çanta/set "taşınabilir" işaretlenir; başka depoya taşınınca içindekilerle birlikte gider. Araç da taşınabilir bir konumdur (plaka/marka/model; plaka kayıtta zorunlu değil, operasyona çıkışta zorunlu olacak). Her konumun barkodu/NFC/RFID'i ve etiket adresi (`/e/<barkod>`) vardır. Ekipmanın konumu depo ya da iç birimdir (aynı anda tek yer); her taşıma (teslim eden/alan, not) geçmişe düşer. Depo sayfasında ağaç, ekipman durum özeti, ekipman listesi ve taşıma geçmişi. Konum sayfasındaki "Boşalt" onayla, alt ağaç dahil tüm ekipmanı başka konuma taşır ya da konumsuz bırakır (her ekipman için geçmiş kaydı). İçinde ekipman/aktif iç birim olan konum pasife alınamaz. Toplu aktarım: `konumlar` sayfası; ekipman sayfasında `konum` sütunu |
| Sarf malzeme | Stok takipli kalemler (7 kategori, SI + saha ölçü birimleri). Mevcut stok, uyarı eşiği, SKT/TETT (gıda ve içecekte zorunlu). Stok girişi/çıkışı/sayım düzeltmesi `SarfHareketi`'ne yazılır; eşik altı ve SKT/TETT yaklaşan/geçen kalemler listede ve ana sayfada uyarı olur. Toplu aktarım: `sarflar` sayfası |
| Aksesuar | Ekipmana uyumlu, stoksuz ama demirbaş gibi tek tek kayıtlı ürünler (durum: aktif/hurda/kayıp). Toplu aktarım: `aksesuarlar` sayfası |
| Sarf/aksesuar ↔ ekipman | Çoka çok: ekipman tipine (tipteki tüm ekipmanda görünür) ve/veya tek tek ekipmana (barkodla) bağlanır; ekipman sayfasında "Uyumlu Sarf ve Aksesuar" olarak listelenir |
| Garanti takibi | `garantiBitis`; ekipman sayfasında kalan/geçen gün, listede Garanti süzgeci, ana sayfada "yakında bitecek" (60 gün) ve "bitmiş" sayaçları; bakım kaydında "garanti kapsamında" işareti |
| İstatistik blokları | Ana sayfa: durum dağılımı, kategoriye ve depolara göre ekipman; ekipman sayfası: bakım sayısı, bakımda geçen süre, envanterde kalma süresi; depo sayfası: durum özeti |
| A4 künye | `/equipment/:id/kunye`: Bakanlık + birim logosu, il müdürlüğü / AKE adı / "Ekipman Künyesi" anteti, Ekipman Bilgileri (solda görsel, sağda bilgiler), özellikler, TKYS/TİF bölümü (kayıt yoksa damga), Ekler; tek sayfa yazdırılır. Logo kuralları `utils/logo.js` |
| Toplu Veri Aktarımı | Excel/CSV/JSON içe ve dışa aktarım; önizleme → onay; boş hücre değeri korur, `-` siler |

### TKYS kuralı

Taşınır Kayıt ve Yönetim Sistemi (TKYS) alanları Taşınır Mal Yönetmeliği, HMB Taşınır İşlemleri Rehberi ve TKYS adım adım kılavuzuna göre tanımlıdır. **TİF numarası girilmeyen ekipman "TKYS'ye kayıtlı değil" sayılır**; ekipman listesinde (filtre: *TKYS Durumu*), detay sayfasında, ana sayfa sayacında ve dışa aktarılan envanter raporunda (`tkysDurum` sütunu) görünür.

## Kod yapısı

```
app.js            Express, oturum, flash, route bağlama, açılış seed'leri
lang/tr.js        TÜM arayüz metinleri (res.locals.t) — koda Türkçe metin yazılmaz
models/           Organization, AnaKategori, EkipmanTipi, Demirbase
routes/           auth, dashboard, organization, equipment, data
utils/            barcode.js, dataIO.js (toplu aktarım çekirdeği)
views/            EJS görünümleri (partials/ içinde header, sidebar, footer)
seeds/            anaKategori.js, ekipmanTipi.js
```

Yeni modül eklerken: dil anahtarları → model → route → view → `utils/dataIO.js` (`STRUCTURE`, `ORDER`, `PROCESSORS`, `loadRows`) → liste sayfasına İçe/Dışa Aktar düğmeleri.

## Kurallar

- Silme yerine pasife alma; AKE silinmez, slug'ı başkasına verilmez.
- Depoya gerçek ekipman/personel verisi (seri no, TC vb.) girmez; örnek dosyalar ayrıca paylaşılır.
- Seed'ler idempotenttir; ekipman tipi `slug` benzersizdir.

## Yol haritası

Ekipman → Personel → Eğitim ve Sertifika → Raporlama → Ayarlar → Operasyon Takibi. Planlanan: TCMB kur çevrimi, depo ve ekipman grubu, sarf/aksesuar, araç, tedarikçi, roller ve yetkiler, denetim kaydı.
