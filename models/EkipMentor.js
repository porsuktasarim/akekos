const mongoose = require('mongoose');

/**
 * Mentorluk — ekip bazlıdır, kişiye bağlanmaz; yalnız akredite OLMAYAN alt birimler için atanır.
 * Mentör akredite bir kişidir ve o ekibin üyesi değildir. Ekip akredite olunca mentorluk kayıtları otomatik sona erer (bitis yazılır).
 */
const EkipMentorSchema = new mongoose.Schema({
  org:       { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  personel:  { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', required: true },
  baslangic: { type: Date, default: Date.now },
  bitis:     { type: Date, default: null },
  aktif:     { type: Boolean, default: true },
}, { timestamps: true });

EkipMentorSchema.index({ org: 1, personel: 1 }, { unique: true, partialFilterExpression: { aktif: true } });
EkipMentorSchema.index({ personel: 1, aktif: 1 });

module.exports = mongoose.model('EkipMentor', EkipMentorSchema);
