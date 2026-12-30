'use strict';
const { m, satir } = require('../dsl');
module.exports = require('./_talimat')({
  kod: "boo_yemekhane", baslik: "Yemekhane Talimatı", giris: "Harekât üssünde ilan edilen ve çıktısı alınarak asılan talimattır.",
  
  maddeler: [
  "YEMEK SAATLERİ DIŞINDA YEMEKHANEYE GÖREVLİDEN BAŞKASI GİREMEZ.",
  "YEMEKHANE PERSONELİ HARİCİNDE SERVİS VE MUTFAK İŞLERİNE HİÇ KİMSE MÜDAHALE EDEMEZ.",
  "YEMEKHANEDE SİGARA İÇMEK YASAKTIR.",
  "YEMEKHANEYE GİRMEDEN ÖNCE VE SONRA ELLERİNİZİ TEMİZLEYİNİZ.",
  "YEMEKHANEYE TEMİZ KIYAFETLERİNİZLE GİRİNİZ.",
  "YEMEK DAĞITIMI SIRASINDA TEK SIRA OLUP SIRANIZI BEKLEYİNİZ.",
  "YEMEĞİNİZİ YEDİKTEN SONRA BEKLEMEYİP, YEMEKHANEDEN HEMEN AYRILINIZ.",
  "ARTIKLARI VE BOŞ KAPLARI DÜZGÜN BİR ŞEKİLDE ÇÖP KUTUSUNA ATINIZ.",
  "!YEMEKHANEYİ TEMİZ TUTUNUZ."
],
});
