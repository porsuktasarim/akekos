'use strict';
const { m, satir, h, p, bitir } = require('../dsl');
/** Sabit metinli talimat belgesi: maddeler çıktıda sıralı yazılır; yetkili adı/unvanı/tarihi doldurulur */
module.exports = ({ kod, baslik, giris, maddeler, ust = [] }) => bitir({
  kod, ek: 'TALİMAT', baslik, cok: false, afad: false, giris,
  duzen: [
    ...ust,
    ...maddeler.map((x, i) => p(x.startsWith('!') ? x.slice(1) : `${i + 1}. ${x}`, { buyuk: true })),
    satir(m('yetkili', 'Yetkili — adı soyadı', 2), m('yetkili_unvan', 'Unvan / görev', 1), m('tarih', 'Tarih', 1, { giris: 'tarih' })),
    p('Yetkili imza: ______________________________'),
  ],
});
