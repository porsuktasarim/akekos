'use strict';
const { m, satir, h, p, bitir } = require('../dsl');
module.exports = bitir({
  kod: 'ek19', ek: 'EK-19', baslik: 'Görev Özeti Formu', cok: false,
  giris: 'Etkilenen bölgeyi terk etmeden önce tüm Kentsel Arama ve Kurtarma ekipleri tarafından doldurulacaktır. Doldurulan formlar Afet ve Acil Durum Yönetim Merkezine / Arama Kurtarma Koordinasyon Merkezine teslim edilecektir.',
  duzen: [
    satir(m('ekip_adi', 'Ekibin adı')),
    h('İrtibat bilgileri (yaşanılan ülkede)'),
    satir(m('irtibat_adi', 'Adı', 2), m('irtibat_telefon', 'Telefon', 1)),
    satir(m('irtibat_eposta', 'E-mail', 1), m('irtibat_faks', 'Faks', 1)),
    satir(m('varis', 'Varış tarihi ve saati', 1), m('ayrilis', 'Ayrılış tarihi ve saati', 1)),
    satir(m('sektorler', 'Görev verilen alan(lar), operasyon sektörleri', 1, { giris: 'cok', h: 110 })),
    h('Sonuçlar'),
    satir(m('canli', 'Çıkarılan canlı afetzedeler — sayı', 1, { giris: 'sayi' }), m('olu', 'Çıkarılan ölü afetzedeler — sayı', 1, { giris: 'sayi' })),
  ],
  onDoldur: (op) => ({ ekip_adi: op.ekipAdi || '', varis: op.varisMetni || '', ayrilis: op.ayrilisMetni || '', sektorler: op.gorevSektorleri || '' }),
});
