const mongoose = require('mongoose');

/** KKD stok girişi (alım): kalem + marka/model + miktar + tarih + fatura no. Düzenlenmez; yeni alım yeni kayıt olur, hatalı kayıt pasife alınır. */
const KkdStokSchema = new mongoose.Schema({
  kalem:   { type: mongoose.Schema.Types.ObjectId, ref: 'KkdKalemi', required: true, index: true },
  marka:   { type: String, trim: true, default: '' },
  model:   { type: String, trim: true, default: '' },
  renk:    { type: String, trim: true, default: '' },
  miktar:  { type: Number, required: true, min: 1 },
  tarih:   { type: Date, default: null },
  faturaNo:{ type: String, trim: true, default: '' },
  not:     { type: String, trim: true, default: '' },
  aktif:   { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('KkdStok', KkdStokSchema);
