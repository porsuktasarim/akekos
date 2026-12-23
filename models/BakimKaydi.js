'use strict';
const mongoose = require('mongoose');

/**
 * Bakım kaydı — ekipmanın bakım/kalibrasyon/onarım/kontrol geçmişi.
 * Açılan kayıt ekipmanı "Bakımda" yapar; kapatılınca önceki duruma döner.
 * Kayıt silinmez: iptal (yanlış açılan) ya da pasife alma (aktif:false) kullanılır.
 */
const TURLER  = ['periyodik', 'kalibrasyon', 'onarim', 'kontrol'];
const SONUCLAR = ['uygun', 'uygun_degil', 'parca_degisti'];

const BakimKaydiSchema = new mongoose.Schema({
  demirbas: { type: mongoose.Schema.Types.ObjectId, ref: 'Demirbase', required: true, index: true },
  tur:      { type: String, enum: TURLER, default: 'periyodik' },
  durum:    { type: String, enum: ['acik', 'kapali', 'iptal'], default: 'acik' },
  acilisTarihi:  { type: Date, default: Date.now },
  kapanisTarihi: { type: Date, default: null },
  yapan:    { type: String, default: '', trim: true },       // bakımı yapan (serbest metin)
  sonuc:    { type: String, enum: [...SONUCLAR, ''], default: '' },
  not:      { type: String, default: '', trim: true },
  belge:    { ad: String, yol: String },                      // rapor / sertifika
  garantiKapsaminda: { type: Boolean, default: false },       // garanti kapsamında yapılan bakım/onarım
  oncekiDurum: { type: String, default: 'aktif' },            // açılırken ekipmanın durumu
  aktif:    { type: Boolean, default: true },
}, { timestamps: true });

const BakimKaydi = mongoose.model('BakimKaydi', BakimKaydiSchema);
BakimKaydi.TURLER = TURLER;
BakimKaydi.SONUCLAR = SONUCLAR;
module.exports = BakimKaydi;
