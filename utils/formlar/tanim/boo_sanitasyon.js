'use strict';
const { m, satir } = require('../dsl');
module.exports = require('./_talimat')({
  kod: "boo_sanitasyon", baslik: "Sanitasyon Talimatı", giris: "Harekât üssünde ilan edilen ve çıktısı alınarak asılan talimattır.",
  
  maddeler: [
  "TEK KULLANIMLIK MALZEMELERİNİZİ GİRİŞTE BULUNAN ÇÖP KUTUSUNA ATIN (MASKE, BONE VB)",
  "KİRLENMİŞ KIYAFETLERİNİZİ ÇIKARIN.",
  "ELLERİNİZİ DEZENFEKTE EDİN.",
  "TEMİZ KIYAFETLERİNİZİ GİYEREK KAMP ALANINA GİRİŞ YAPIN."
],
});
