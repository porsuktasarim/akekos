const mongoose = require('mongoose');

/**
 * Eğitim türü — Ayarlar › Eğitim Türleri'nden yönetilir (varsayılan veri yok).
 *  belgeTuru: bu eğitimin personel dosyasındaki hangi belge türüne denk geldiği (ör. İlk Yardım Eğitimi → İlk Yardımcı Belgesi).
 *             Seçilirse eğitim kaydı (ve dosyası) o belge türünün karşılığı sayılır; Belge Takibi'nde "tamam" görünür.
 *  zorunlu:   iç personelin hepsi için zorunlu eğitim (eksikse Eğitim Takibi'nde ve kişi sayfasında uyarı).
 *  sureli:    sertifikanın geçerlilik bitişi zorunludur; gecerlilikYil formda "+N yıl" düğmesini verir (tarih yine elle girilir).
 *  karekodda: işaretliyse kişinin bu eğitimdeki GEÇERLİ (süresi dolmamış) kaydı karekod sayfasında gösterilir; veren kurum, saat, belge no ve dosya asla gösterilmez.
 * Akreditasyon için gerekli eğitimler HizmetAlani.duzeyler[].gerekliEgitimler'de tutulur.
 */
const EgitimTuruSchema = new mongoose.Schema({
  ad:           { type: String, required: true, trim: true, unique: true },
  aciklama:     { type: String, default: '', trim: true },
  belgeTuru:    { type: mongoose.Schema.Types.ObjectId, ref: 'BelgeTuru', default: null },
  zorunlu:      { type: Boolean, default: false },
  sureli:       { type: Boolean, default: false },
  karekodda:    { type: Boolean, default: false },   // geçerli kaydı, herkese açık /k/<kod> sayfasında (ad, tarih, geçerlilik) görünsün
  gecerlilikYil:{ type: Number, default: null, min: 1, max: 20 },
  sira:         { type: Number, default: 100 },
  aktif:        { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('EgitimTuru', EgitimTuruSchema);
