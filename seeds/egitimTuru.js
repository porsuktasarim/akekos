/**
 * Eğitim türleri seed'i — idempotent: yalnız eksik adları ekler, Ayarlar'da yapılan düzenlemeleri ezmez.
 * Liste AFAD'ın eğitim/akreditasyon kılavuzlarındaki ve arama kurtarma ekiplerinde yaygın eğitim adlarından derlenmiştir;
 * başlangıç önerisidir. Zorunluluk ve gerekli düzey eşlemeleri kurumun kararıdır, Ayarlar › Eğitim Türleri ve Hizmet Alanları'ndan yapılır.
 */
const EgitimTuru = require('../models/EgitimTuru');
const BelgeTuru = require('../models/BelgeTuru');

const VARSAYILAN = [
  { ad: 'Afet Farkındalık Eğitimi',                       sira: 1 },
  { ad: 'Hafif Arama ve Kurtarma Eğitimi',                sira: 2 },
  { ad: 'Kentsel Arama ve Kurtarma (Orta Düzey) Eğitimi', sira: 3 },
  { ad: 'Akarsuda Arama ve Kurtarma Temel Eğitimi',       sira: 4 },
  { ad: 'Temel İlk Yardım Eğitimi',                       sira: 5, belge: 'ilk_yardimci', sureli: true, gecerlilikYil: 3 },
  { ad: 'Amatör Telsiz Kullanımı Eğitimi',                sira: 6 },
  { ad: 'Arama Kurtarma Ekip Organizasyonu Eğitimi',      sira: 7 },
  { ad: 'KBRN Farkındalık Eğitimi',                       sira: 8 },
  { ad: 'İş Sağlığı ve Güvenliği Eğitimi',                sira: 9 },
];

module.exports = async function seedEgitimTurleri() {
  const genel = await BelgeTuru.findOne({ kod: 'egitim_sertifika' }).select('_id').lean();
  for (const v of VARSAYILAN) {
    if (await EgitimTuru.exists({ ad: v.ad })) continue;
    const b = v.belge ? await BelgeTuru.findOne({ kod: v.belge }).select('_id').lean() : genel;
    await EgitimTuru.create({ ad: v.ad, sira: v.sira, zorunlu: false, sureli: !!v.sureli, gecerlilikYil: v.gecerlilikYil || null, belgeTuru: b ? b._id : null });
  }
};
