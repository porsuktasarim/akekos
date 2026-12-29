'use strict';
const Y = require('../yardimci');
module.exports = {
  kod: 'ek18', ek: 'EK-18', sablon: 'ek18-seferberlik-sonlandirma.pdf', baslik: 'Seferberliğin Sonlandırılması Formu', cok: false,
  alanlar: [
    { id: 'ekip_kodu', giris: 'metin', k: [223.3, 178.1, 247.3, 199], hiza: 'orta', boyut: 8 },
    { id: 'ekip_no', giris: 'metin', k: [247.3, 178.1, 286.2, 199], hiza: 'orta', boyut: 8 },
    { id: 'ekip_adi', giris: 'metin', k: [223.3, 199, 535.4, 219.9] },
    { id: 'ayrilis_tarihi', giris: 'tarih', tur: 'parcali', kutular: [[223.3, 250.6, 247.3, 271.5], [247.3, 250.6, 296.5, 271.5]], parcala: Y.gunAy },
    { id: 'ayrilis_saati', giris: 'saat', tur: 'parcali', kutular: [[404.4, 250.6, 431.9, 271.5], [431.9, 250.6, 459.2, 271.5]], parcala: Y.saatDk },
    { id: 'ayrilma_noktasi', giris: 'metin', k: [223.3, 271.5, 535.4, 292.4] },
    { id: 'ulasim', giris: 'metin', k: [223.3, 292.4, 535.4, 313.3] },
    { id: 'sayi', giris: 'sayi', tur: 'parcali', kutular: [[223.3, 349.7, 247.3, 370.6], [247.3, 349.7, 273.8, 370.6], [273.8, 349.7, 296.5, 370.6]], parcala: Y.rakamlar(3) },
    { id: 'kopek', giris: 'sayi', tur: 'parcali', kutular: [[404.4, 349.7, 431.9, 370.6], [431.9, 349.7, 459.2, 370.6], [459.2, 349.7, 486.6, 370.6]], parcala: Y.rakamlar(3) },
    { id: 'donanim_ton', giris: 'metin', k: [223.3, 370.6, 296.5, 391.5], hiza: 'orta' },
    { id: 'donanim_m3', giris: 'metin', k: [404.4, 370.6, 486.6, 391.5], hiza: 'orta' },
    { id: 'zemin', giris: 'metin', k: [223.3, 425.9, 535.4, 446.8] },
    { id: 'yukleme', giris: 'metin', k: [223.3, 446.8, 535.4, 467.7] },
    { id: 'konaklama', giris: 'metin', k: [223.3, 467.7, 535.4, 488.6] },
    { id: 'diger', giris: 'cok', tur: 'cok', k: [222, 510, 536, 598] },
    { id: 'dolduran_tarih', giris: 'tarih', tur: 'parcali', kutular: [[154.8, 624.7, 195.6, 652.8], [195.6, 624.7, 273.8, 652.8]], parcala: Y.gunAy },
    { id: 'dolduran_isim', giris: 'metin', k: [323, 628, 423, 644] },
    { id: 'dolduran_unvan', giris: 'metin', k: [426, 615, 536, 628] },
  ],
  onDoldur: (op) => ({ ekip_kodu: op.ekipKodu || 'TUR', ekip_no: op.ekipNo || '', ekip_adi: op.ekipAdi || '' }),
};
