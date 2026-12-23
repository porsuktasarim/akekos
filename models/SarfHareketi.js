'use strict';
const mongoose = require('mongoose');

/** Sarf stok hareketi: giriş, çıkış ya da sayım düzeltmesi. Kayıt silinmez. */
const SarfHareketiSchema = new mongoose.Schema({
  sarf:    { type: mongoose.Schema.Types.ObjectId, ref: 'Sarf', required: true, index: true },
  tur:     { type: String, enum: ['giris', 'cikis', 'sayim'], required: true },
  miktar:  { type: Number, required: true },            // hareket miktarı (sayımda yeni miktar)
  onceki:  { type: Number, default: 0 },
  sonraki: { type: Number, default: 0 },
  teslimAlan: { type: String, default: '', trim: true },
  aciklama:   { type: String, default: '', trim: true },
  tarih:   { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('SarfHareketi', SarfHareketiSchema);
