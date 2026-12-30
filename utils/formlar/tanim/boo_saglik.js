'use strict';
const { m, satir } = require('../dsl');
module.exports = require('./_talimat')({
  kod: "boo_saglik", baslik: "Sağlık Çadırı Talimatı", giris: "Harekât üssünde ilan edilen ve çıktısı alınarak asılan talimattır.",
  
  maddeler: [
  "NORMAL DURUMLARDA, SAĞLIK PERSONELİ HARİCİNDE SAĞLIK ÇADIRINA GİRMEK YASAKTIR.",
  "SAĞLIK ÇADIRINDA SİGARA İÇMEK YASAKTIR.",
  "SAĞLIK ÇADIRINA GİRMEDEN ÖNCE ELLERİNİZİ TEMİZLEYİNİZ.",
  "MASKE KULLANINIZ.",
  "İÇERİDE HASTA VARKEN İÇERİ GİRMEYİNİZ.",
  "DÜZENLİ KULLANDIĞINIZ İLAÇLARI ALMAK İÇİN ÇADIRA GİRMEYİNİZ; SAĞLIK EKİBİYLE İLETİŞİME GEÇİNİZ."
],
});
