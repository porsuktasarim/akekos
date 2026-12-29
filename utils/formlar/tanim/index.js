'use strict';
/** Form kayıt defteri: kod → tanım. Yeni AFAD formu eklemek için tanim/ klasörüne dosya ve buraya satır eklenir. */
const LISTE = [require('./ek5'), require('./ek6'), require('./ek10'), require('./ek18'), require('./ek19')];
const FORMLAR = {};
for (const f of LISTE) FORMLAR[f.kod] = f;
module.exports = { FORMLAR, LISTE, bul: kod => FORMLAR[kod] || null };
