const mongoose = require('mongoose');

/**
 * Akreditasyon hizmet alanı (Kentsel Arama Kurtarma, Doğa Arama Kurtarma …) — varsayılan veri yok, Ayarlar'dan elle eklenir.
 * duzeyler: bu alandaki akreditasyon düzeyleri, düşükten yükseğe sıralı (Kentsel: hafif, orta, ağır · Doğa: düşük, orta, yüksek …).
 *           Her düzeyin asgari üye sayısı vardır (boşsa denetlenmez); ekip akreditasyonu düzeyine göre uygulanır.
 * gerekliEgitimler: düzeyin bireysel akreditasyonu için gerekli eğitim türleri (Ayarlar › Hizmet Alanları, düzeyin yanındaki sekme). egitimDenetimi: bkz. alan.
 * duzeyDenetimi: işaretliyse ekibe üye alırken kişinin düzeyi ekibin düzeyine eşit ya da üstü olmalıdır (kapalıyken yalnız aynı alanda etkin akreditasyon aranır).
 */
const HizmetAlaniSchema = new mongoose.Schema({
  ad:       { type: String, required: true, trim: true, unique: true },
  duzeyler: [{ _id: false, ad: { type: String, required: true, trim: true }, asgariUye: { type: Number, default: null, min: 0 },
    gerekliEgitimler: [{ type: mongoose.Schema.Types.ObjectId, ref: 'EgitimTuru' }] }],   // bireysel akreditasyon için gerekli eğitimler (düzey başına)
  duzeyDenetimi: { type: Boolean, default: false },
  egitimDenetimi: { type: Boolean, default: false },   // işaretliyse kişi akreditasyonu, düzeyin gerekli eğitimleri eksikken kaydedilemez (kapalıyken yalnız uyarı)
  sira:     { type: Number, default: 100 },
  aktif:    { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('HizmetAlani', HizmetAlaniSchema);
