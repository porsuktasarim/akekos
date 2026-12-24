const mongoose = require('mongoose');

/**
 * Akreditasyon hizmet alanı (Kentsel Arama Kurtarma, Doğa Arama Kurtarma …) — varsayılan veri yok, Ayarlar'dan elle eklenir.
 * duzeyler: bu alandaki akreditasyon düzeyleri (Kentsel: hafif, orta, ağır · Doğa: yüksek, orta, düşük …), sıralı.
 */
const HizmetAlaniSchema = new mongoose.Schema({
  ad:       { type: String, required: true, trim: true, unique: true },
  duzeyler: [{ type: String, trim: true }],
  sira:     { type: Number, default: 100 },
  aktif:    { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('HizmetAlani', HizmetAlaniSchema);
