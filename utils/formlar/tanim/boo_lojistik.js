'use strict';
const { m, satir } = require('../dsl');
module.exports = require('./_talimat')({
  kod: "boo_lojistik", baslik: "Lojistik Çadırı Talimatı", giris: "Harekât üssünde ilan edilen talimat.",
  
  maddeler: [
  "Lojistik Personeli Dışında İçeriye Kimse Giremez.",
  "Kapalı Alanda Jenaratör’ü Çalıştırmayınız.",
  "Elektrik Kablosu Bulunan Malzemelerin Kablosuna Basmayınız.",
  "Islak Zeminde Elektrikli Malzeme Kullanmayınız.",
  "Yanıcı Sıvı Ve Gazların Yanına Yanmasına Sebep Verecek Maddeler İle Yaklaşmayınız.",
  "Lojistik Malzemesinin Arızalanması Durumunda Derhal Lojistik Yetkilisine Bilgi Veriniz."
],
});
