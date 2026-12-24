const mongoose = require('mongoose');

/**
 * KKD / iş güvenliği malzemesi kalemi (zimmet tutanağındaki liste) — Ayarlar > KKD Kalemleri'nden yönetilir.
 * Envanterden (Demirbaş) ayrıdır. Beden tek satırda virgülle yazılır ("M,L,XL" / "40,42,44"); boşsa kalem bedensizdir.
 */
const KkdKalemiSchema = new mongoose.Schema({
  ad:       { type: String, required: true, unique: true, trim: true },
  bedenler: { type: String, default: '', trim: true },
  marka:    { type: String, default: '', trim: true },
  model:    { type: String, default: '', trim: true },
  miktar:   { type: Number, default: null, min: 0 },   // eldeki toplam adet (sayım); boş = sayılmadı
  sira:     { type: Number, default: 100 },
  aktif:    { type: Boolean, default: true },
}, { timestamps: true });

/** "M, L,XL, M" → ['M','L','XL'] (sıra korunur, yineleyenler atılır) */
KkdKalemiSchema.statics.bedenListesi = function (s) {
  const seen = new Set(), out = [];
  for (const x of String(s || '').split(',').map(v => v.trim()).filter(Boolean)) {
    const key = x.toLocaleLowerCase('tr-TR');
    if (!seen.has(key)) { seen.add(key); out.push(x); }
  }
  return out;
};

module.exports = mongoose.model('KkdKalemi', KkdKalemiSchema);
