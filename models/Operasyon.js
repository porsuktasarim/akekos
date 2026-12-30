const mongoose = require('mongoose');

/**
 * Operasyon (görev) kaydı. Bir ekibin (alt birim) tek bir afet görevi: seferberlikten demobilizasyona.
 *  ceride: görev ceridesi adımları (kod → başlangıç/bitiş saati); kadro: göreve katılanlar ve o göreve özel rolleri.
 * AFAD formları ayrı kayıtlardır (OperasyonForm).
 */
const CerideSchema = new mongoose.Schema({
  kod:      { type: String, default: '' },     // sabit adım kodu; boşsa elle eklenmiş kayıt
  ad:       { type: String, default: '', trim: true },   // elle eklenen kaydın metni
  baslangic:{ type: Date, default: null },
  bitis:    { type: Date, default: null },
}, { _id: false });

/** Ekip toplanma çağrısı: arama listesi + geliş/imza kaydı (kişi başına bir satır) */
const CagriSchema = new mongoose.Schema({
  personel:    { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', required: true },
  aramaZamani: { type: Date, default: null },
  sira:        { type: Number, default: null },    // grup içi ağırlık (0 = grubun ilk arananı/lideri)
  gorev:       { type: String, default: '' },     // ekip içi tanımlı görev(ler) (yükleme anındaki kopya)
  donus:       { type: Date, default: null },     // bu kişinin ekibini aramayı bitirip kendi arayanına (grup liderine) döndüğü saat
  grup:        { type: String, default: '', trim: true },
  arayan:      { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', default: null },   // bu kişiyi arayacak kişi (boş: aramayı başlatan)
  baslatan:    { type: Boolean, default: false },  // aramayı başlatan
  sonuc:       { type: String, default: '' },      // geliyor | ulasilamadi | gelemez
  not:         { type: String, default: '', trim: true },
  geldiZamani: { type: Date, default: null },      // toplanma noktasına geliş (imza saati)
}, { _id: true });

const KadroSchema = new mongoose.Schema({
  personel:   { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', required: true },
  roller:     [{ type: String }],                 // bu operasyonda fiilen üstlendiği roller (ROLLER anahtarları); biri yeterliyse diğeri işaretlenmez
  rol:        { type: String, default: '' },        // utils/operasyon.js ROLLER anahtarı
  telsizKodu: { type: String, default: '', trim: true },
}, { _id: true });

const OperasyonSchema = new mongoose.Schema({
  ad:        { type: String, required: true, trim: true },
  afetTuru:  { type: String, default: '', trim: true },
  bolge:     { type: String, default: '', trim: true },
  olayZamani:{ type: Date, default: null },
  aramaIlk:     { type: Date, default: null },   // ilk aranan kişinin aranma saati
  aramaSon:     { type: Date, default: null },   // son aranan kişinin aranma saati
  baslamaZamani:{ type: Date, default: null },   // operasyonun başlatıldığı gün-saat (varsayılan: kayıt anı)
  ekip:      { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },   // alt birim
  ekipAdi:   { type: String, default: '', trim: true },                                        // formlarda yazılacak ad
  ekipKodu:  { type: String, default: 'TUR', trim: true },                                     // Olimpik ülke kodu
  ekipNo:    { type: String, default: '', trim: true },                                        // ulusal ekip numarası
  durum:     { type: String, default: 'hazirlik' },
  varisZamani:   { type: Date, default: null },
  ayrilisZamani: { type: Date, default: null },
  gorevSektorleri: { type: String, default: '', trim: true },
  not:       { type: String, default: '' },
  ceride:    [CerideSchema],
  kadro:     [KadroSchema],
  cagri:     [CagriSchema],
  aktif:     { type: Boolean, default: true },
  olusturan: { type: String, default: '' },
}, { timestamps: true });

OperasyonSchema.index({ ekip: 1, aktif: 1, createdAt: -1 });

module.exports = mongoose.model('Operasyon', OperasyonSchema);
