const mongoose = require('mongoose');

/**
 * Birim türü (hiyerarşi temeli) — Ayarlar > Birim Türleri'nden yönetilir.
 *  ust    : bu türün bağlanabileceği üst türler (zorunlu değil; boşsa kısıt yok)
 *  sonek  : resmî adın sonuna eklenen ortak kısım ("İl Tarım ve Orman Müdürlüğü", "Bölge Müdürlüğü"…)
 *  uyari  : birim eklenirken ad alanının altında gösterilen uyarı ("“Bölge Müdürlüğü” öncesini yazınız")
 *  rol    : sistem davranışı — bakanlik | birim | ake | alt_birim (slug, merkez il, kademe buna bağlı)
 */
const BirimTuruSchema = new mongoose.Schema({
  kod:    { type: String, required: true, unique: true, trim: true },
  ad:     { type: String, required: true, trim: true },
  sonek:  { type: String, trim: true, default: '' },
  uyari:  { type: String, trim: true, default: '' },
  ust:    [{ type: mongoose.Schema.Types.ObjectId, ref: 'BirimTuru' }],
  rol:    { type: String, enum: ['bakanlik', 'birim', 'ake', 'alt_birim'], default: 'birim' },
  sira:   { type: Number, default: 100 },
  sistem: { type: Boolean, default: false },   // rolü kilitli türler (Bakanlık, AKE, Alt Birim)
  aktif:  { type: Boolean, default: true },
}, { timestamps: true });

/** Resmî ad: ad + sonek (ad zaten sonekle bitiyorsa tekrarlanmaz) */
BirimTuruSchema.statics.adOlustur = function (ad, sonek) {
  const a = String(ad || '').trim(), s = String(sonek || '').trim();
  if (!s) return a;
  const tr = x => x.toLocaleLowerCase('tr-TR');
  return tr(a).endsWith(tr(s)) ? a : `${a} ${s}`.trim();
};

module.exports = mongoose.model('BirimTuru', BirimTuruSchema);
