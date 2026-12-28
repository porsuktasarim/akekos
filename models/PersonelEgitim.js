const mongoose = require('mongoose');

/**
 * Kişinin aldığı eğitim: eğitim türüne bağlı kayıt. Sertifika dosyası olmadan da açılabilir ("dosya bekleniyor").
 * Dosyalar uploads/_ozel/egitim/<kayıt>/ altında durur, statik sunulmaz; kaldırma = pasife alma (dosya saklanır).
 * Türün belgeTuru varsa bu kayıt personel belge kontrol listesinde o belge türünün karşılığı sayılır (utils/egitim.js belgeKayitlari).
 */
const DosyaSchema = new mongoose.Schema({
  ad: String, yol: String, boyut: { type: Number, default: 0 }, tip: { type: String, enum: ['pdf', 'jpg', 'png'] },
  aktif: { type: Boolean, default: true }, tarih: { type: Date, default: Date.now },
}, { timestamps: false });

const PersonelEgitimSchema = new mongoose.Schema({
  personel:   { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', required: true, index: true },
  tur:        { type: mongoose.Schema.Types.ObjectId, ref: 'EgitimTuru', required: true },
  tarih:      { type: Date, required: true },                    // eğitimin / sertifikanın tarihi
  gecerlilik: { type: Date, default: null },                     // boş = süresiz
  veren:      { type: String, trim: true, default: '' },         // eğitimi veren kurum
  saat:       { type: Number, default: null, min: 0 },
  belgeNo:    { type: String, trim: true, default: '' },
  not:        { type: String, trim: true, default: '' },
  dosyalar:   [DosyaSchema],
  aktif:      { type: Boolean, default: true },
}, { timestamps: true });
PersonelEgitimSchema.index({ personel: 1, tur: 1 });

module.exports = mongoose.model('PersonelEgitim', PersonelEgitimSchema);
