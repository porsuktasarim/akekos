const mongoose = require('mongoose');

/** Genel ayarlar (anahtar-değer) — Ayarlar > Genel Ayarlar'dan yönetilir. */
const AyarSchema = new mongoose.Schema({
  anahtar: { type: String, required: true, unique: true, trim: true },
  deger:   { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

AyarSchema.statics.al = async function (anahtar, varsayilan) {
  const x = await this.findOne({ anahtar }).select('deger').lean();
  return x && x.deger !== undefined && x.deger !== null ? x.deger : varsayilan;
};
AyarSchema.statics.yaz = function (anahtar, deger) {
  return this.updateOne({ anahtar }, { $set: { deger } }, { upsert: true });
};

/** Varsayılanlar ve sınırlar (tek yerde) */
AyarSchema.statics.VARSAYILAN = { belgeMaxMb: 10, belgeUyariGun: 60, akrYil: 3, akrYilUzatma: 5, akrUyariGun: 90, akrGiderGun: 90, akrAskiGun: 365, akrBildirimGun: 15 };
AyarSchema.statics.SINIR = { belgeMaxMb: [1, 50], belgeUyariGun: [1, 365], akrYil: [1, 10], akrYilUzatma: [1, 10], akrUyariGun: [1, 365], akrGiderGun: [1, 365], akrAskiGun: [1, 730], akrBildirimGun: [1, 90] };

module.exports = mongoose.model('Ayar', AyarSchema);
