'use strict';
const { m, satir, p, bitir } = require('../dsl');
const sat = [];
for (let i = 1; i <= 14; i++) sat.push(satir(m(`n${i}_bas`, `${i}. Başlangıç`, 1, { giris: 'saat' }), m(`n${i}_bit`, 'Bitiş', 1, { giris: 'saat' }), m(`n${i}_ad`, 'Nöbetçi (ad soyad)', 3), m(`n${i}_yer`, 'Görev yeri / not', 2)));
module.exports = bitir({
  kod: 'boo_nobet', ek: 'BoO', baslik: 'Harekât Üssü Nöbet Çizelgesi', afad: false, cok: true,
  giris: 'Kamp alanı güvenliği için nöbet çizelgesi.',
  duzen: [
    satir(m('ekip_adi', 'Ekip', 2), m('tarih', 'Tarih', 1, { giris: 'tarih' }), m('amir', 'Nöbet amiri', 2)),
    p('Kamp alanı güvenlik personeli aynı zamanda kamp alanında yangın gözcüsüdür.'),
    ...sat,
  ],
  onDoldur: (op) => ({ ekip_adi: op.ekipAdi || '' }),
});
