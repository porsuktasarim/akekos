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

**Ortam değişkenleri:** `MONGO_URI`, `SESSION_SECRET`, `VERI_ANAHTARI` (T.C./pasaport şifreleme anahtarı; en az 16 karakter, kaybedilirse şifreli alanlar çözülemez — ayrıca yedekleyin). Yükleme dizini `uploads` kalıcı birimde (`akekos_uploads`) olmalıdır.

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
| Personel | İç personel (kendi AKE'si; yedek üye işaretlenebilir) ve dış personel (kurum dışı / başka AKE / operasyonda geçici görevli); kamu/özel, çalıştığı birim/kurum, unvan, öğrenim, ehliyet/SRC, acil durum kişisi, il değişikliği, kullanıcı adı. **T.C. kimlik no ve pasaport no isteğe bağlıdır; AES-256-GCM ile şifreli saklanır** (`utils/gizli.js`), mükerrer kontrolü/arama HMAC-SHA256 ile yapılır, ekranda maskeli görünür (`100*****46`), tam değer yalnız "göster" tıklamasıyla açılır ve günlüğe yazılır, dışa aktarılmaz. Anahtar ortam değişkeni `VERI_ANAHTARI`'dır (en az 16 karakter; depoya girmez, ayrıca yedeklenmelidir — yoksa T.C./pasaport kaydedilemez). Sağlık için serbest metin yok; yalnız belge + geçerlilik + uygunluk. Silme yok, pasife alma |
| Personel belgeleri | Ayarlar › Belge Türleri'nde tanımlı türler (12 varsayılan; zorunlu / süreli / iç-dış bayrakları) için personel sayfasında kontrol listesi: **Eksik · Dosya bekleniyor · Süresi yaklaşıyor · Süresi dolmuş · Tamam**. Yalnız **PDF, JPEG, PNG** (içerik imzasıyla denetlenir, dosya adındaki uzantıya güvenilmez), en çok 5 dosya; boyut sınırı (varsayılan 10 MB) ve süre uyarısı (varsayılan 60 gün) Ayarlar › Personel'dendir. Dosya yüklemeden kayıt açılabilir ("daha sonra yükle"). Dosyalar `uploads/_ozel/personel/<kişi>/` altında rastgele adla durur; `/uploads` statik sunumundan **çıkarılmıştır**, yalnız kimlik doğrulamalı rotadan (`nosniff`, `no-store`) sunulur. Belge/dosya kaldırma = pasife alma. **Belge Takibi** sayfası (`/personnel/documents`): tüm aktif personelde eksik, dosyası beklenen, süresi dolan/yaklaşan belgeler (birim ve tür süzgeci). Toplu aktarım: `personel_belgeleri` sayfası (belge bilgileri; dosya aktarılmaz) |
| Personel KKD zimmeti | Ayarlar › KKD Kalemleri'nde (25 kalem seed: "Malzeme Zimmet ve Taahhüt Tutanağı" listesi; bedenler boş gelir, elle girilir) tanımlı malzemeler kişiye zimmetlenir. Beden tek satırda virgülle yazılır (`M,L,XL` / `40,42,44`); bedenli kalemde beden seçimi zorunludur, boş bırakılan kalem bedensizdir. Her kaleme **stok girişleri** eklenir (marka, model, miktar, alım tarihi, fatura no; aynı markadan farklı tarihli alımlar ayrı kayıttır, kayıtlar düzenlenmez, hatalı olan pasife alınır). Stok sayfası **giriş, çıkış (zimmet) ve iade hareketlerini** tarih sırasıyla, her girişin çıkan/kalan adediyle gösterir. Zimmet verirken isteğe bağlı olarak bir stok girişi seçilir; marka, model ve renk girişten gelir (elle de yazılır) ve zimmet kaydında saklanır. Ayarlar listesi toplam miktarı, zimmetli ve depodaki adedi (miktar − zimmetli) gösterir. **Tutanağın 2. sayfası** zimmetli her kalem için beden, marka, model, renk ve adedi listeler. Adet ve teslim tarihi tutulur; iade tarihi yazılınca zimmet geçmişe geçer, hatalı kayıt pasife alınır. `/personnel/:id/kkd/tutanak`: tutanak antetli (Bakanlık/birim logosu, il müdürlüğü, AKE adı) A4 sayfa olarak yazdırılır; zimmetli kalemler "Var" sütununda beden ve adetle işaretlenir. İmzalı tutanak taraması personel belgesi olarak yüklenir. Toplu aktarım: `personel_kkd` sayfası |
| Akreditasyon | **Ekip akreditasyonu** alt birime (ekibe), **kişi akreditasyonu** kişiye aittir; AKE'nin kendisi akredite olmaz. Her kayıt: hizmet alanı, düzey, belge no, başlangıç, bitiş, durum (**etkin · askıda · iptal · çekildi**; hesaplanan "süresi yaklaşıyor/doldu"; yeni kayıt girilince öncekinin durumu **kapalı** olur, silinmez) ve taranmış belge (PDF/JPEG/PNG, `uploads/_ozel/akreditasyon/`). **Tarihler elle girilir** (bitiş tarihi zorunludur, kendiliğinden doldurulmaz); formdaki "+3 yıl / +5 yıl" düğmeleri yalnız tıklanınca doldurur. Her **değişiklik, durum değişikliği ve pasife alma açıklama (gerekçe) ister** ve Değişiklik Geçmişi'ne yazılır; durum tarihi de elle girilir. Bir alt birimin aynı anda tek ekip akreditasyonu, bir kişinin hizmet alanı başına tek kişisel akreditasyonu olur (farklı alanlarda ayrı akreditasyonlar bulunabilir). Düzeltme yerine yeni kayıt girilir: düzenlemede hizmet alanı ve düzey değişmez, hatalı kayıt pasife alınır. **Akreditasyon Takibi** (`/accreditations`): süresi dolan, yaklaşan (varsayılan 90 gün), askıdaki akreditasyonlar ve asgari üye sayısının altındaki ekipler. Kişinin sayfasında "Akreditasyon ve ekipler" kartı |
| Ekipler ve üyelik | `/teams`: alt birimler; ekip sayfasında akreditasyon (+ geçmiş), üyeler ve **ekip içi görevleri** (bir kişiye birden çok görev verilebilir), mentörler. **Akredite ekibe yalnız aynı hizmet alanında etkin akreditasyonu olan kişi alınır;** hizmet alanında "düzey denetimi" işaretliyse kişinin düzeyi ekibin düzeyine eşit ya da üstü olmalıdır (sıra Ayarlar'daki düşükten yükseğe sıradır). Kişi birden çok ekipte üye olabilir, ancak aynı hizmet alanında iki akredite ekipte olamaz. Asgari üye sayısı her düzey için hizmet alanında tanımlıdır; ekibin düzeyine göre otomatik uygulanır, altına inilince uyarı çıkar. **Mentörlük** ekip bazlıdır: yalnız akredite olmayan ekibe, etkin kişisel akreditasyonu olan ve ekibin üyesi olmayan kişi atanır; ekip akredite olunca mentörlük kayıtları kendiliğinden sona erer. Üye giriş/çıkış ve mentörlük başlangıç/bitiş tarihleri elle girilir; görev değişikliği, üye çıkarma ve mentörlük bitirme açıklama ister. Ekip sayfasında **Değişiklik Geçmişi** kartı (`DegisiklikKaydi`: işlem, özet, açıklama, kullanıcı, tarih) bulunur. Üye çıkarma = pasife alma |
| Ayarlar › Ekip Görevleri | Yönetilen görev listesi (seed: Ekip Lideri, Ekip Lideri Yardımcısı, Tim Lideri, Üye). Her görev için isteğe bağlı "bir ekipte en fazla" sayısı (seed'de Ekip Lideri 1) ve **yetki düzeyi** (seed: Ekip Lideri *yönetir*, Yardımcı ve Tim Lideri *düzenler*, Üye *yalnız kendi ekip sayfası*) |
| Yetki (ekip kapsamlı) | Girişteki kullanıcı adı, personelin `kullaniciAdi` alanıyla eşleşirse kişi tanınır; **eşleşme yoksa (geliştirme aşaması, şifresiz giriş) tam yetki** verilir. Personel formundaki **Sistem yöneticisi** işareti tam yetki verir (kişi kendi kullanıcı adını işaretsiz bağlayıp kendini kilitleyemez). Diğerleri yalnız ekip görevlerinin yetkisini taşır: **Yönetir** (ekip lideri) = ekibin kişilerini görür/düzenler, pasife alır (kişi, belge, KKD), TC/pasaport gösterir, ekip üyelik/mentör/akreditasyonunu yönetir; **Düzenler** = ekibin kişilerini görür ve düzenler, belge/KKD/kişisel akreditasyon ekler, pasife alamaz, TC göstermez; **Yalnız ekip sayfası** = kendi kaydı ve kendi ekip sayfası. **Mentör** her zaman *düzenler* düzeyindedir (mentörü olduğu ekibin kişileri). Kişi listesi, Belge Takibi, Ekipler ve Akreditasyon Takibi kapsama göre süzülür; yeni personel, Ayarlar ve Toplu Aktarım yalnız tam yetkilidir. Ekipman, Depo, Sarf/Aksesuar ve Panel henüz yetkiye bağlı değildir. Mantık `utils/yetki.js` |
| Ayarlar (`/settings`) | Tek **Ayarlar ana sayfası**, her modül için ayrı bölüm: Organizasyon, Personel (belge türleri; belge boyut sınırı ve süre uyarısı), Akreditasyon ve Ekipler (hizmet alanları, ekip görevleri, süre ayarları), KKD, Ekipman. Eski "Genel Ayarlar" kaldırıldı |
| Ayarlar › Akreditasyon süreleri | Varsayılanlar AFAD Akreditasyon Yönetmeliği'nden gelir, hepsi değiştirilebilir ("Mevzuat değerlerini yaz" düğmesi): geçerlilik 3 yıl (md.20/1), performansla uzatma 5 yıl (md.23/1), süre uyarısı 90 gün (md.23/5), uygunsuzluğu giderme 90 gün (md.23/4), askı süresi 365 gün (md.23/4), değişiklik bildirimi 15 gün (md.14/3, 21/2). `Ayar` anahtarları: `akrYil, akrYilUzatma, akrUyariGun, akrGiderGun, akrAskiGun, akrBildirimGun` |
| Ayarlar › Belge Türleri / Hizmet Alanları | Belge türleri idempotent seed'le gelir (`seeds/belgeTuru.js`). Hizmet alanları, düzeyleri ve düzey başına asgari üye sayısı varsayılan veri olmadan **elle** girilir (tek satırda `Hafif:20, Orta:30, Ağır:40`; sıra düşükten yükseğe); alanda "düzey denetimi" işareti ekibe üye alırken düzey kuralını açar. Akreditasyon ve ekip kuralları bunları kullanır |
| Toplu Veri Aktarımı | Excel/CSV/JSON içe ve dışa aktarım; önizleme → onay; boş hücre değeri korur, `-` siler |

### TKYS kuralı

Taşınır Kayıt ve Yönetim Sistemi (TKYS) alanları Taşınır Mal Yönetmeliği, HMB Taşınır İşlemleri Rehberi ve TKYS adım adım kılavuzuna göre tanımlıdır. **TİF numarası girilmeyen ekipman "TKYS'ye kayıtlı değil" sayılır**; ekipman listesinde (filtre: *TKYS Durumu*), detay sayfasında, ana sayfa sayacında ve dışa aktarılan envanter raporunda (`tkysDurum` sütunu) görünür.

## Kod yapısı

```
app.js            Express, oturum, flash, route bağlama, açılış seed'leri
lang/tr.js        TÜM arayüz metinleri (res.locals.t) — koda Türkçe metin yazılmaz
models/           Organization, AnaKategori, EkipmanTipi, Demirbase, Konum, Sarf, Aksesuar, BakimKaydi, Personel, PersonelBelge, BelgeTuru, KkdKalemi, KkdStok, KkdZimmet, HizmetAlani, Ayar, Akreditasyon, EkipGorevi, EkipUyelik, EkipMentor
routes/           auth, dashboard, organization, equipment, depot, supply, personnel, personnelDocs, personnelKkd, accreditations, teams, settings, data
utils/            barcode.js, dataIO.js (toplu aktarım çekirdeği), gizli.js (TC/pasaport şifreleme), belge.js (belge yükleme/süre), akreditasyon.js (süre/düzey/uygunluk kuralları, saf), ekip.js (ekip üyelik ve akreditasyon denetimleri), antet.js (çıktı anteti), ozelEngel.js
views/            EJS görünümleri (partials/ içinde header, sidebar, footer)
seeds/            anaKategori.js, ekipmanTipi.js, birimTuru.js, belgeTuru.js, kkdKalemi.js, ekipGorevi.js, hizmetAlani.js (eski düz düzey listesini `{ad, asgariUye}` biçimine çevirir)
```

Yeni modül eklerken: dil anahtarları → model → route → view → `utils/dataIO.js` (`STRUCTURE`, `ORDER`, `PROCESSORS`, `loadRows`) → liste sayfasına İçe/Dışa Aktar düğmeleri.

### Ekip noktaları
Personel listesinde her kişinin bağlı birimi (AKE/birim) sütununda, aktif üyesi olduğu her ekip (alt birim) için bir renkli nokta görünür; üzerine gelince ekibin adı (varsa kısa adı) yazar. Renk birim formundan seçilir (`renk`, #rrggbb); seçilmezse birimin kimliğinden sabit bir renk türetilir (`utils/renk.js`). `renk` sütunu organizasyon toplu aktarımında da vardır.

### Kişi sayfasında ekipler
Personel sayfasında üyesi olunan her ekip "ekip adı – akreditasyon (hizmet alanı) – düzey" biçiminde yazılır (ekibin akreditasyonu yoksa "akreditasyonsuz"). Ekipte `yonet` düzeyi olanlar buradan ekibe ekleyebilir (giriş tarihi, görevler) ve ekipten çıkarabilir (çıkış tarihi, açıklama); işlem ekip sayfasındaki rotaları kullanır (`donus=personel:<id>` ile kişi sayfasına döner), aynı denetimler ve değişiklik günlüğü geçerlidir.

### Liste sıralaması
Her liste tablosunda sütun başlığına tıklanınca sıralanır (ikinci tıklamada ters yön; Türkçe harf ve doğal sayı sırası, boşlar hep sonda).
- Sayfalamalı listeler (kişiler, ekipman, sarf/aksesuar) **sunucuda**, tüm kayıtlar üzerinden sıralanır: `?sirala=<alan>&yon=asc|desc` (`utils/siralama.js`, görünümde `siraTh(alan, etiket)`; tabloya `data-siralama="sunucu"`).
- Diğer tüm tablolar **tarayıcıda** sıralanır (`views/partials/siralama.ejs`; tarih gg.aa.yyyy ve Türkçe sayı biçimi tanınır). Hücreye `data-v` ile sıralama değeri verilebilir; `<th data-sirala="hayir">` ve işlem sütunları (başlığı boş) hariç; tabloyu hariç tutmak için `data-siralama="kapali"`.
- Yeni liste görünümleri bu düzene uymalıdır.

## Kurallar

- Silme yerine pasife alma; AKE silinmez, slug'ı başkasına verilmez.
- Depoya gerçek ekipman/personel verisi (seri no, TC vb.) girmez; örnek dosyalar ayrıca paylaşılır.
- Seed'ler idempotenttir; ekipman tipi `slug` benzersizdir.

## Yol haritası

Ekipman → Personel → Eğitim ve Sertifika → Raporlama → Ayarlar → Operasyon Takibi.

**Personel aşamaları:** (1) kayıt, hesap, Ayarlar listeleri — tamam; (2) belgeler, süre takibi, KKD zimmeti ve tutanak — tamam; (3A) akreditasyon (ekip ve kişi ayrı), ekip içi görev, mentorluk — tamam; toplu aktarım: `akreditasyonlar`, `ekip_uyeleri`, `ekip_mentorleri` sayfaları; (3B) ekip kapsamlı yetki katmanı — tamam. Ayrıca: üye kimliği QR'ı ile herkese açık sınırlı kimlik sayfası (rastgele, yenilenebilir kod) sırada. Yetki katmanı (3B, ekip kapsamlı) tamamdır; şifreli giriş ve rol yönetimi gelince tam yetki kuralı (kullanıcı adı eşleşmeyen = tam) kaldırılacaktır.

Planlanan diğerleri: araç, tedarikçi, roller ve yetkiler, denetim kaydı.
