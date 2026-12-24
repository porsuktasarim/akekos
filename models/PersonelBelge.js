const mongoose = require('mongoose');

/**
 * Personel belgesi: bir kişinin belge türüne bağlı kaydı. Dosya olmadan da açılabilir ("daha sonra yükle");
 * dosya yoksa personel dosyasında "dosya bekleniyor" olarak görünür. Sağlık belgelerinde yalnız belge, geçerlilik ve uygunluk tutulur
 * (hastalık ayrıntısı yazılmaz). Dosyalar kimlik doğrulamalı rotadan sunulur; kaldırma = pasife alma (dosya saklanır).
 */
const DosyaSchema = new mongoose.Schema({
  ad:    { type: String },
  yol:   { type: String },
  boyut: { type: Number, default: 0 },
  tip:   { type: String, enum: ['pdf', 'jpg', 'png'] },
  aktif: { type: Boolean, default: true },
  tarih: { type: Date, default: Date.now },
}, { timestamps: false });

const PersonelBelgeSchema = new mongoose.Schema({
  personel:      { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', required: true, index: true },
  tur:           { type: mongoose.Schema.Types.ObjectId, ref: 'BelgeTuru', required: true },
  baslik:        { type: String, trim: true, default: '' },     // ör. sertifika adı (bir türde birden çok kayıt olabilir)
  belgeNo:       { type: String, trim: true, default: '' },
  verilisTarihi: { type: Date, default: null },
  gecerlilik:    { type: Date, default: null },                  // boş = süresiz
  uygunluk:      { type: String, enum: ['', 'uygun', 'uygun_degil'], default: '' },
  not:           { type: String, trim: true, default: '' },
  dosyalar:      [DosyaSchema],
  aktif:         { type: Boolean, default: true },
}, { timestamps: true });

PersonelBelgeSchema.statics.UYGUNLUK = ['uygun', 'uygun_degil'];

module.exports = mongoose.model('PersonelBelge', PersonelBelgeSchema);
