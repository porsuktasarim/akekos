const mongoose = require('mongoose');

/**
 * Personel — iç (kendi AKE'sinin personeli, yedek üye dahil) ve dış (kurum dışı / başka AKE / operasyonda geçici görevli).
 * TC kimlik ve pasaport no şifreli saklanır (utils/gizli.js); tcHmac yalnız mükerrer kontrolü ve arama içindir.
 * Dosya/belge, KKD zimmeti ve akreditasyon sonraki aşamalarda bağlanır.
 */
const TURLER = ['ic', 'dis'];
const SEKTORLER = ['kamu', 'ozel'];
const KAN_GRUPLARI = ['A Rh+', 'A Rh-', 'B Rh+', 'B Rh-', 'AB Rh+', 'AB Rh-', '0 Rh+', '0 Rh-'];
const OGRENIM = ['ilkogretim', 'lise', 'onlisans', 'lisans', 'yuksek_lisans', 'doktora'];

const PersonelSchema = new mongoose.Schema({
  ad:        { type: String, required: true, trim: true },
  soyad:     { type: String, required: true, trim: true },
  tur:       { type: String, enum: TURLER, default: 'ic' },
  sektor:    { type: String, enum: SEKTORLER, default: 'kamu' },
  calistigiYer: { type: String, default: '', trim: true },       // çalıştığı birim/kurum (serbest metin)
  yedek:     { type: Boolean, default: false },                   // yedek üye
  orgId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },  // bağlı AKE (iç personelde zorunlu)

  tcSifreli: { type: String, default: '' },
  tcHmac:    { type: String, default: '', index: true },
  tcMaske:   { type: String, default: '' },
  pasaport:  {
    tur:       { type: String, default: '', trim: true },
    noSifreli: { type: String, default: '' },
    noMaske:   { type: String, default: '' },
    gecerlilik:{ type: Date, default: null },
  },

  dogumTarihi: { type: Date, default: null },
  kanGrubu:  { type: String, enum: [...KAN_GRUPLARI, ''], default: '' },
  telsizCagriKodu: { type: String, default: '', trim: true, uppercase: true },   // amatör telsiz çağrı kodu (ör. TA1ABC); isteğe bağlı, karekod sayfasında görünür
  telefon:   { type: String, default: '', trim: true },
  eposta:    { type: String, default: '', trim: true, lowercase: true },
  adres:     { type: String, default: '', trim: true },
  acilKisi:  {
    ad:       { type: String, default: '', trim: true },
    yakinlik: { type: String, default: '', trim: true },
    telefon:  { type: String, default: '', trim: true },
  },
  unvan:     { type: String, default: '', trim: true },
  ogrenim:   { type: String, enum: [...OGRENIM, ''], default: '' },
  ehliyetler:[{ ad: { type: String, trim: true }, gecerlilik: { type: Date, default: null } }],   // Ehliyet B, SRC-1 …
  ilDegisikligi: { type: String, enum: ['evet', 'hayir', ''], default: '' },                    // 5 yıl içinde il değişikliği düşünüyor mu

  foto:      { yol: { type: String, default: '' }, tarih: { type: Date, default: null } },   // kimlik kartı fotoğrafı (uploads/_ozel/personel/<id>/)
  kimlikKodu:{ type: String, trim: true, unique: true, sparse: true },    // kimlik kartı karekodundaki rastgele kod (/k/<kod>); kart kaybolunca yenilenir
  kimlikKoduTarihi: { type: Date, default: null },

  kullaniciAdi: { type: String, trim: true, lowercase: true, unique: true, sparse: true },   // iç personelde hesap; dış/geçici için isteğe bağlı
  rol:       { type: String, default: 'uye', trim: true },                                    // roller sonraki işte; şimdilik yer tutucu
  notlar:    { type: String, default: '', trim: true },
  aktif:     { type: Boolean, default: true },
}, { timestamps: true });

PersonelSchema.virtual('adSoyad').get(function () { return `${this.ad} ${this.soyad}`; });
PersonelSchema.index({ ad: 1, soyad: 1 });

const Personel = mongoose.model('Personel', PersonelSchema);
Object.assign(Personel, { TURLER, SEKTORLER, KAN_GRUPLARI, OGRENIM });
module.exports = Personel;
