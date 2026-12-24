const mongoose = require('mongoose');

/** Kişiye zimmetli KKD kalemi. İade edilince iadeTarihi dolar (geçmiş korunur); hatalı kayıt pasife alınır. */
const KkdZimmetSchema = new mongoose.Schema({
  personel:    { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', required: true, index: true },
  kalem:       { type: mongoose.Schema.Types.ObjectId, ref: 'KkdKalemi', required: true },
  beden:       { type: String, trim: true, default: '' },
  stok:        { type: mongoose.Schema.Types.ObjectId, ref: 'KkdStok', default: null },   // hangi alım girişinden verildi (isteğe bağlı)
  marka:       { type: String, trim: true, default: '' },     // verildiği andaki bilgi (tutanağın 2. sayfası)
  model:       { type: String, trim: true, default: '' },
  renk:        { type: String, trim: true, default: '' },
  adet:        { type: Number, default: 1, min: 1, max: 99 },
  teslimTarihi:{ type: Date, default: Date.now },
  iadeTarihi:  { type: Date, default: null },
  not:         { type: String, trim: true, default: '' },
  aktif:       { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('KkdZimmet', KkdZimmetSchema);
