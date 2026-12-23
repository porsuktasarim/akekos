'use strict';
const mongoose = require('mongoose');

/**
 * Taşıma/devir kaydı (transfer logu): ekipmanın ya da taşınabilir bir konumun
 * (kutu, çanta…) bir yerden başka yere hareketi. Kayıt silinmez.
 */
const KonumHareketiSchema = new mongoose.Schema({
  tur:      { type: String, enum: ['ekipman', 'konum'], required: true },
  ekipman:  { type: mongoose.Schema.Types.ObjectId, ref: 'Demirbase', default: null, index: true },
  konum:    { type: mongoose.Schema.Types.ObjectId, ref: 'Konum', default: null, index: true },   // taşınan konum (tur:'konum')
  kaynak:   { type: mongoose.Schema.Types.ObjectId, ref: 'Konum', default: null },
  hedef:    { type: mongoose.Schema.Types.ObjectId, ref: 'Konum', default: null },
  kaynakYol: { type: String, default: '' },       // o andaki yol metni (sonradan ad değişse de geçmiş doğru kalsın)
  hedefYol:  { type: String, default: '' },
  teslimEden: { type: String, default: '', trim: true },
  teslimAlan: { type: String, default: '', trim: true },
  not:      { type: String, default: '', trim: true },
  tarih:    { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('KonumHareketi', KonumHareketiSchema);
