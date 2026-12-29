const mongoose = require('mongoose');

/** Bir operasyona ait AFAD formu kaydı (bir tür birden çok kez doldurulabilir: çalışma alanı, afetzede, rapor dönemi…). degerler: { alanId: değer } */
const OperasyonFormSchema = new mongoose.Schema({
  operasyon: { type: mongoose.Schema.Types.ObjectId, ref: 'Operasyon', required: true },
  kod:       { type: String, required: true },          // utils/formlar/tanim/<kod>
  baslik:    { type: String, default: '', trim: true },  // listede ayırt etmek için (ör. "C-6", "Afetzede 03")
  degerler:  { type: mongoose.Schema.Types.Mixed, default: {} },
  aktif:     { type: Boolean, default: true },
  olusturan: { type: String, default: '' },
}, { timestamps: true, minimize: false });

OperasyonFormSchema.index({ operasyon: 1, kod: 1, aktif: 1 });

module.exports = mongoose.model('OperasyonForm', OperasyonFormSchema);
