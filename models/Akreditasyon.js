const mongoose = require('mongoose');

/**
 * Akreditasyon kaydı — ekip (alt birim) ya da kişi için.
 *  - Ekip: bir alt birimin aynı anda en fazla bir "yerli" (durum aktif | askida) akreditasyonu olur.
 *  - Kişi: aynı hizmet alanında en fazla bir yerli akreditasyonu olur; farklı alanlarda ayrı kayıtlar olabilir.
 * Yeni akreditasyon girilince aynı kapsamdaki önceki kayıt "kapali" olur (silinmez). Süresi dolmuş kayıt durum "aktif" kalır; "doldu" hesaplanır.
 * aktif:false = hatalı kaydın pasife alınması (yer açar). Dosyalar uploads/_ozel/akreditasyon/<id>/ altındadır, statik sunulmaz.
 */
const DURUMLAR = ['aktif', 'askida', 'iptal', 'cekildi', 'kapali'];
const HEDEFLER = ['ekip', 'kisi'];

const AkreditasyonSchema = new mongoose.Schema({
  hedef:       { type: String, enum: HEDEFLER, required: true },
  org:         { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },   // hedef=ekip: alt birim
  personel:    { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', default: null },       // hedef=kisi
  hizmetAlani: { type: mongoose.Schema.Types.ObjectId, ref: 'HizmetAlani', required: true },
  duzey:       { type: String, default: '', trim: true },
  belgeNo:     { type: String, default: '', trim: true },
  baslangic:   { type: Date, required: true },
  bitis:       { type: Date, required: true },
  durum:       { type: String, enum: DURUMLAR, default: 'aktif' },
  durumTarihi: { type: Date, default: null },
  durumNotu:   { type: String, default: '', trim: true },
  not:         { type: String, default: '', trim: true },
  dosyalar: [{
    ad: String, yol: String, boyut: Number, tip: String,
    aktif: { type: Boolean, default: true }, tarih: { type: Date, default: Date.now },
  }],
  aktif:       { type: Boolean, default: true },
}, { timestamps: true });

AkreditasyonSchema.index({ hedef: 1, org: 1 });
AkreditasyonSchema.index({ hedef: 1, personel: 1, hizmetAlani: 1 });

const Akreditasyon = mongoose.model('Akreditasyon', AkreditasyonSchema);
Object.assign(Akreditasyon, { DURUMLAR, HEDEFLER });
module.exports = Akreditasyon;
