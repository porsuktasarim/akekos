'use strict';
const { m, sec, satir, h, p, bitir } = require('../dsl');
const sat = [];
for (let i = 1; i <= 24; i++) sat.push(satir(m(`r${i}_ad`, `${i}. Adı soyadı`, 3), m(`r${i}_imza`, 'İmza', 2)));
module.exports = bitir({
  kod: 'brifing_teblig', ek: 'BRİFİNG', baslik: 'Görev Brifing Tebliğ Formu', cok: true, afad: false,
  giris: 'Verilen görevin ekip personeline tebliğ edildiğini gösteren form.',
  duzen: [
    satir(m('ekip_adi', 'Ekip', 2), m('tarih', 'Tarih', 1, { giris: 'tarih' }), m('saat', 'Saat', 1, { giris: 'saat' })),
    satir(m('yer', 'Brifing yeri', 1), m('veren', 'Brifingi veren — ad soyad', 1), m('veren_unvan', 'Görevi', 1)),
    satir(m('gorev', 'Verilen görev (yer, sektör, çalışma alanı)', 1, { giris: 'cok', h: 44 })),
    satir(sec('konular', 'Brifingde anlatılan konular', { gorev: 'Görev tanımı', guzergah: 'Güzergâh / ulaşım', hava: 'Hava ve zemin durumu', emniyet: 'Emniyet ve güvenlik', haberlesme: 'Haberleşme / telsiz', lojistik: 'Lojistik', saglik: 'Sağlık', yapi: 'Yapı / hasar durumu', rapor: 'Raporlama sıklığı' }, { coklu: true })),
    satir(m('not', 'Notlar', 1, { giris: 'cok', h: 44 })),
    h('Tebliğ alan personel'),
    p('Aşağıda adı yazılı personel, yukarıda belirtilen görevi ve brifing konularını tebellüğ etmiştir.'),
    ...sat,
  ],
  onDoldur: (op) => ({ ekip_adi: op.ekipAdi || '' }),
});
