'use strict';
/** Form kayıt defteri: kod → tanım. Yeni AFAD formu eklemek için tanim/ klasörüne dosya ve buraya satır eklenir. */
const LISTE = [require('./ek5'), require('./ek6'), require('./ek10'), require('./ek18'), require('./ek19'), require('./ek3'), require('./ek4'), require('./ek13'), require('./ek14'), require('./ek20'), require('./etkilenen'), require('./kayipzayi'), require('./boo_kurulum'), require('./boo_nobet'), require('./boo_giris_cikis'), require('./boo_kamp'), require('./boo_lojistik'), require('./boo_saglik'), require('./boo_yemekhane'), require('./boo_sanitasyon'), require('./boo_telsiz'), require('./saglik_kkd'), require('./brifing_teblig'), require('./ek2')];
const FORMLAR = {};
for (const f of LISTE) FORMLAR[f.kod] = f;
module.exports = { FORMLAR, LISTE, bul: kod => FORMLAR[kod] || null };
