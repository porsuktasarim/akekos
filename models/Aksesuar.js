'use strict';
const mongoose = require('mongoose');

/**
 * Aksesuar — ekipmanlara uyumlu ürün (ör. yedek batarya, kılıf). Stok takibi yoktur:
 * demirbaş gibi tek tek kayıt altındadır ama sarf edilmez. Ekipman tipleri ve/veya tek tek ekipmanlarla çoka çok ilişkilidir.
 */
const DURUMLAR = ['aktif', 'hurda', 'kayip'];

const AksesuarSchema = new mongoose.Schema({
  barkod:   { type: String, unique: true, sparse: true, trim: true },
  nfcId:    { type: String, default: '', trim: true },
  rfidEpc:  { type: String, default: '', trim: true },
  ad:       { type: String, required: true, trim: true },
  marka:    { type: String, default: '', trim: true },
  model:    { type: String, default: '', trim: true },
  seriNo:   { type: String, default: '', trim: true },
  durum:    { type: String, enum: DURUMLAR, default: 'aktif' },
  orgId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  konumId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Konum', default: null },
  ekipmanTipleri: [{ type: mongoose.Schema.Types.ObjectId, ref: 'EkipmanTipi' }],
  ekipmanlar:     [{ type: mongoose.Schema.Types.ObjectId, ref: 'Demirbase' }],
  aciklama: { type: String, default: '', trim: true },
  aktif:    { type: Boolean, default: true },
}, { timestamps: true });

const Aksesuar = mongoose.model('Aksesuar', AksesuarSchema);
Aksesuar.DURUMLAR = DURUMLAR;
module.exports = Aksesuar;
