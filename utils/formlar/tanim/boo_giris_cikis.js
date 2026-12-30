'use strict';
const { m, satir, p, bitir } = require('../dsl');
const sat = [];
for (let i = 1; i <= 24; i++) sat.push(satir(m(`r${i}_ad`, `${i}. Adı soyadı / kurum`, 3), m(`r${i}_giris`, 'Giriş', 1, { giris: 'saat' }), m(`r${i}_cikis`, 'Çıkış', 1, { giris: 'saat' }), m(`r${i}_not`, 'Amaç / not', 2)));
module.exports = bitir({
  kod: 'boo_giris_cikis', ek: 'BoO', baslik: 'Harekât Üssü Giriş-Çıkış Kontrol Formu', afad: false, cok: true,
  giris: 'Harekât üssüne giriş ve çıkışların nöbetçi personel tarafından kaydı.',
  duzen: [
    satir(m('ekip_adi', 'Ekip', 2), m('tarih', 'Tarih', 1, { giris: 'tarih' }), m('nobetci', 'Nöbetçi (ad soyad)', 2)),
    p('Kamp alanına giriş ve çıkışlar nöbetçi personel tarafından kayıt altına alınır. Saatler 24 saatlik biçimde (sa:dk) yazılır.'),
    ...sat,
  ],
  onDoldur: (op) => ({ ekip_adi: op.ekipAdi || '' }),
});
