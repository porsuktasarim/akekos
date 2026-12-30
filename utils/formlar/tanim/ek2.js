'use strict';
const { m, satir, h, p, bitir } = require('../dsl');
const sat = [];
for (let i = 1; i <= 24; i++) sat.push(satir(m(`m${i}_ad`, `${i}. Alt başlık / malzeme`, 2.2), m(`m${i}_marka`, 'Marka', 1), m(`m${i}_cins`, 'Cinsi', 1), m(`m${i}_adet`, 'Adedi', 0.6, { giris: 'sayi' }), m(`m${i}_yer`, 'Yeri', 1), m(`m${i}_durum`, 'Durumu', 1), m(`m${i}_agirlik`, 'Ağırlık (kg)', 0.8), m(`m${i}_hacim`, 'Hacim (m³)', 0.8)));
module.exports = bitir({
  kod: 'ek2', ek: 'EK-2', baslik: 'Araç ve Malzeme Manifestosu', cok: true,
  giris: 'Göreve götürülen araçların ve malzemelerin listesi. Birden fazla araç için ayrı form açılabilir.',
  duzen: [
    satir(m('ekip_adi', 'Ekip', 2), m('tarih', 'Tarih', 1, { giris: 'tarih' })),
    h('Araç bilgileri'),
    satir(m('plaka', 'Plaka', 1), m('marka', 'Marka', 1), m('model', 'Model', 1), m('cinsi', 'Cinsi', 1), m('renk', 'Rengi', 1), m('amac', 'Kullanım amacı', 1)),
    h('Malzeme listesi'),
    ...sat,
    satir(m('dolduran_isim', 'Formu dolduran — isim', 2), m('dolduran_unvan', 'Unvan / pozisyon', 1)),
  ],
  onDoldur: (op) => ({ ekip_adi: op.ekipAdi || '' }),
});
