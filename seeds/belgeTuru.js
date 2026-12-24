/** Personel belge türleri seed'i — idempotent: yalnız eksik kodları ekler, düzenlemeleri ezmez. */
const BelgeTuru = require('../models/BelgeTuru');

const VARSAYILAN = [
  { kod: 'uye_bilgi_formu',   ad: 'Üye Bilgi Formu',                     zorunlu: true,  sira: 1 },
  { kod: 'ikametgah',         ad: 'İkametgâh Bilgi Formu',               zorunlu: true,  sira: 2, sureli: true },
  { kod: 'saglik_bilgi_formu',ad: 'Sağlık Bilgi Formu',                  zorunlu: true,  sira: 3 },
  { kod: 'uye_katilim',       ad: 'Üye Katılım Beyannamesi',             zorunlu: true,  sira: 4 },
  { kod: 'kkd_tutanak',       ad: 'İş Güvenliği Malzemesi, KKD Teslim Tutanağı ve Taahhütnamesi', zorunlu: true, sira: 5 },
  { kod: 'etik',              ad: 'Arama Kurtarma Etik Hususlar',        zorunlu: true,  sira: 6 },
  { kod: 'ilk_yardimci',      ad: 'İlk Yardımcı Belgesi',                zorunlu: false, sira: 7, sureli: true },
  { kod: 'gonulluluk',        ad: 'Gönüllülük Başvurusu',                zorunlu: true,  sira: 8 },
  { kod: 'calisma_belgesi',   ad: 'Çalışma Belgesi',                     zorunlu: false, sira: 9 },
  { kod: 'is_yeri_saglik',    ad: 'İş Yeri Sağlık Raporu',               zorunlu: true,  sira: 10, sureli: true },
  { kod: 'asi_karti',         ad: 'Aşı Kartı',                           zorunlu: false, sira: 11, sureli: true },
  { kod: 'egitim_sertifika',  ad: 'Eğitim Sertifikaları',                zorunlu: false, sira: 12, sureli: true },
];

module.exports = async function seedBelgeTurleri() {
  for (const v of VARSAYILAN) {
    if (!(await BelgeTuru.exists({ kod: v.kod }))) await BelgeTuru.create({ ic: true, dis: false, ...v });
  }
};
