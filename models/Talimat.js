const mongoose = require('mongoose');
/**
 * Harekât üssü talimat metni (madde listesi). ekip = null → sistem varsayılanı (Ayarlar), dolu → o ekibin kendi metni.
 * Kayıt yoksa kodda gömülü varsayılan metin (utils/formlar/tanim/boo_*.js) kullanılır. Silinmez; "varsayılana dön" kaydı pasife alır.
 */
const TalimatSchema = new mongoose.Schema({
  kod:      { type: String, required: true },
  ekip:     { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },
  maddeler: [{ type: String, trim: true }],
  aktif:    { type: Boolean, default: true },
  guncelleyen: { type: String, default: '' },
}, { timestamps: true });
TalimatSchema.index({ kod: 1, ekip: 1 });
module.exports = mongoose.model('Talimat', TalimatSchema);
