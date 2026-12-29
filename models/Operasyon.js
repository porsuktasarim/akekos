const mongoose = require('mongoose');

/**
 * Operasyon (görev) kaydı. Bir ekibin (alt birim) tek bir afet görevi: seferberlikten demobilizasyona.
 *  ceride: görev ceridesi adımları (kod → başlangıç/bitiş saati); kadro: göreve katılanlar ve o göreve özel rolleri.
 * AFAD formları ayrı kayıtlardır (OperasyonForm).
 */
const CerideSchema = new mongoose.Schema({
  kod:      { type: String, required: true },
  baslangic:{ type: Date, default: null },
  bitis:    { type: Date, default: null },
}, { _id: false });

const KadroSchema = new mongoose.Schema({
  personel:   { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', required: true },
  rol:        { type: String, default: '' },        // utils/operasyon.js ROLLER anahtarı
  telsizKodu: { type: String, default: '', trim: true },
}, { _id: true });

const OperasyonSchema = new mongoose.Schema({
  ad:        { type: String, required: true, trim: true },
  afetTuru:  { type: String, default: '', trim: true },
  bolge:     { type: String, default: '', trim: true },
  olayZamani:{ type: Date, default: null },
  ekip:      { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },   // alt birim
  ekipAdi:   { type: String, default: '', trim: true },                                        // formlarda yazılacak ad
  ekipKodu:  { type: String, default: 'TUR', trim: true },                                     // Olimpik ülke kodu
  ekipNo:    { type: String, default: '', trim: true },                                        // ulusal ekip numarası
  durum:     { type: String, default: 'hazirlik' },
  varisZamani:   { type: Date, default: null },
  ayrilisZamani: { type: Date, default: null },
  gorevSektorleri: { type: String, default: '', trim: true },
  not:       { type: String, default: '' },
  ceride:    [CerideSchema],
  kadro:     [KadroSchema],
  aktif:     { type: Boolean, default: true },
  olusturan: { type: String, default: '' },
}, { timestamps: true });

OperasyonSchema.index({ ekip: 1, aktif: 1, createdAt: -1 });

module.exports = mongoose.model('Operasyon', OperasyonSchema);
