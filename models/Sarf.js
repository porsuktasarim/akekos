'use strict';
const mongoose = require('mongoose');

/**
 * Sarf malzeme — stok takipli. Her kayıt bir kalemdir (ör. "Nitril eldiven M"), miktar stoktur.
 * Ekipman tipleri ve/veya tek tek ekipmanlarla çoka çok ilişkilidir (uyumlu sarflar).
 * Stok değişimleri SarfHareketi'ne yazılır.
 */
const KATEGORILER = ['kisisel_koruyucu', 'tibbi_ilk_yardim', 'gida_icecek', 'yakit_enerji', 'yapi_baglanti', 'temizlik_hijyen', 'ofis_kayit'];
const OLCU_BIRIMLERI = ['adet', 'paket', 'kutu', 'koli', 'g', 'kg', 'ml', 'L', 'm', 'cm', 'porsiyon', 'cift', 'takim'];
const SKT_ZORUNLU = ['gida_icecek'];      // SKT ve TETT yalnız bu kategoride zorunlu

const SarfSchema = new mongoose.Schema({
  barkod:   { type: String, unique: true, sparse: true, trim: true },
  nfcId:    { type: String, default: '', trim: true },
  rfidEpc:  { type: String, default: '', trim: true },
  ad:       { type: String, required: true, trim: true },
  kategori: { type: String, enum: KATEGORILER, required: true },
  olcuBirimi: { type: String, enum: OLCU_BIRIMLERI, default: 'adet' },
  marka:    { type: String, default: '', trim: true },
  orgId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  konumId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Konum', default: null },
  miktar:      { type: Number, default: 0, min: 0 },
  uyariEsigi:  { type: Number, default: 0, min: 0 },     // miktar bu değere ya da altına inince uyarı; 0 = uyarı yok
  skt:      { type: Date, default: null },
  tett:     { type: Date, default: null },
  ekipmanTipleri: [{ type: mongoose.Schema.Types.ObjectId, ref: 'EkipmanTipi' }],
  ekipmanlar:     [{ type: mongoose.Schema.Types.ObjectId, ref: 'Demirbase' }],
  aciklama: { type: String, default: '', trim: true },
  aktif:    { type: Boolean, default: true },
}, { timestamps: true });

const Sarf = mongoose.model('Sarf', SarfSchema);
Sarf.KATEGORILER = KATEGORILER;
Sarf.OLCU_BIRIMLERI = OLCU_BIRIMLERI;
Sarf.SKT_ZORUNLU = SKT_ZORUNLU;
module.exports = Sarf;
