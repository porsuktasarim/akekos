const mongoose = require('mongoose');

/** Değişiklik günlüğü: akreditasyon ve ekip kayıtlarında yapılan her değişiklik açıklamasıyla (gerekçe) saklanır. Silinmez. */
const DegisiklikKaydiSchema = new mongoose.Schema({
  tur:       { type: String, enum: ['akreditasyon', 'ekip_uyelik', 'ekip_mentor', 'kimlik'], required: true },
  hedef:     { type: mongoose.Schema.Types.ObjectId, required: true },
  org:       { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },
  personel:  { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', default: null },
  islem:     { type: String, required: true },   // olustur | duzenle | durum | pasif | gorev | cikar | ekle
  ozet:      { type: String, default: '' },      // ne değişti (kısa)
  aciklama:  { type: String, default: '' },      // kullanıcının yazdığı gerekçe
  kullanici: { type: String, default: '' },
  tarih:     { type: Date, default: Date.now },
}, { timestamps: false });
DegisiklikKaydiSchema.index({ hedef: 1, tarih: -1 });
DegisiklikKaydiSchema.index({ org: 1, tarih: -1 });

module.exports = mongoose.model('DegisiklikKaydi', DegisiklikKaydiSchema);
