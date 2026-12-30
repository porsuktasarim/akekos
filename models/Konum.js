'use strict';
const mongoose = require('mongoose');

/**
 * Konum — depo ve depo içi birimler tek koleksiyonda (ağaç).
 *   Depo (tip:'depo', ust:null) > Bölüm/Raf > Kutu/Konteyner/Çanta/Set > Ekipman
 * `depo` her zaman kök depoyu gösterir (depo için kendisi). `tasinabilir` olanlar
 * başka depoya/konuma taşınabilir; içindeki ekipman onunla birlikte gider.
 * Kimlik sistemi ekipmanla aynıdır: barkod (sistem üretir) + nfcId + rfidEpc.
 */
const TIPLER = ['depo', 'bolum', 'raf', 'kutu', 'konteyner', 'canta', 'set', 'arac', 'diger'];
const TASINABILIR_VARSAYILAN = ['kutu', 'konteyner', 'canta', 'set', 'arac'];

const KonumSchema = new mongoose.Schema({
  ad:    { type: String, required: true, trim: true },
  tip:   { type: String, enum: TIPLER, default: 'depo' },
  barkod: { type: String, unique: true, sparse: true },
  nfcId:  { type: String, default: '' },
  rfidEpc: { type: String, default: '' },
  orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },  // yalnız depoda; AKE veya alt birim
  ust:   { type: mongoose.Schema.Types.ObjectId, ref: 'Konum', default: null },
  depo:  { type: mongoose.Schema.Types.ObjectId, ref: 'Konum', default: null },          // kök depo
  tasinabilir: { type: Boolean, default: false },
  adres:    { type: String, default: '', trim: true },       // yalnız depoda
  enlem:    { type: String, default: '', trim: true },       // yalnız depoda; GPS (WGS84, ondalık) — Ek-3 harekât üssü bilgisi buradan gelir
  boylam:   { type: String, default: '', trim: true },
  sorumlu:  { type: String, default: '', trim: true },       // Personel modülü gelene kadar serbest metin
  aciklama: { type: String, default: '', trim: true },
  plaka:    { type: String, default: '', trim: true },       // yalnız araçta
  marka:    { type: String, default: '', trim: true },       // yalnız araçta
  model:    { type: String, default: '', trim: true },       // yalnız araçta
  aktif:    { type: Boolean, default: true },
}, { timestamps: true });

KonumSchema.index({ depo: 1, ust: 1 });

const Konum = mongoose.model('Konum', KonumSchema);
Konum.TIPLER = TIPLER;
Konum.TASINABILIR_VARSAYILAN = TASINABILIR_VARSAYILAN;
module.exports = Konum;
