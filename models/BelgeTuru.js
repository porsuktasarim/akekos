const mongoose = require('mongoose');

/** Personel belge türü — Ayarlar > Belge Türleri'nden yönetilir (seed: personel dosyası içindekiler listesi). */
const BelgeTuruSchema = new mongoose.Schema({
  kod:     { type: String, required: true, unique: true, trim: true },
  ad:      { type: String, required: true, trim: true },
  zorunlu: { type: Boolean, default: false },    // eksikse personel dosyasında uyarı verir
  sureli:  { type: Boolean, default: false },    // geçerlilik süresi takip edilir
  ic:      { type: Boolean, default: true },     // iç personel için geçerli
  dis:     { type: Boolean, default: false },    // dış personel için geçerli
  sira:    { type: Number, default: 100 },
  aktif:   { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('BelgeTuru', BelgeTuruSchema);
