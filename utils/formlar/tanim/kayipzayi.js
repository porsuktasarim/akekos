'use strict';
const { m, satir, h, p, bitir } = require('../dsl');
module.exports = bitir({
  kod: 'kayipzayi', ek: 'TUTANAK', baslik: 'Kayıp / Zayi Tutanağı', afad: false, cok: true,
  giris: 'Kaybolan veya zayi olan demirbaş ya da ticari stok mal için düzenlenen tutanaktır.',
  duzen: [
    satir(m('ekip_adi', 'Ekip', 2), m('tarih', 'Tarih', 1, { giris: 'tarih' }), m('saat', 'Saat', 1, { giris: 'saat' })),
    h('Malzeme bilgileri'),
    satir(m('marka', 'Markası', 1), m('model', 'Modeli', 1)),
    satir(m('tanim', 'Eşya tanımı', 1, { giris: 'cok', h: 34 })),
    satir(m('ozellik', 'Fiziki özellikleri', 1, { giris: 'cok', h: 34 })),
    satir(m('demirbas_no', 'Demirbaş numarası', 1), m('seri_no', 'Seri numarası', 1), m('zimmet_no', 'Zimmet numarası', 1)),
    satir(m('yer', 'Tutanak düzenlenen yer', 1)),
    p('Yukarıda bilgileri sunulan demirbaş / ticari stok malın belirtilen gün ve saat itibarıyla kayıp (zayi) olduğu; genel usule göre bulunabileceği her noktanın usulünce kontrol edildiği, bulunmadığı ve bulunamayacağı kesinleştiği için bu tutanağın düzenlendiği, kim tarafından alındığının hiçbir yöntemle tespit edilemediği beyan olunur. Tutanağı düzenleyen ve şahit kişiler kayıp / zayi durumunu kabul, beyan ve tescil etmek için bu belgeyi müştereken imza altına almıştır.'),
    h('Tutanağı düzenleyen'),
    satir(m('duz_isim', 'Adı soyadı', 1), m('duz_gorev', 'Görevi', 1)),
    h('Şahit 1'),
    satir(m('s1_isim', 'Adı soyadı', 1), m('s1_gorev', 'Görevi', 1)),
    h('Şahit 2'),
    satir(m('s2_isim', 'Adı soyadı', 1), m('s2_gorev', 'Görevi', 1)),
    p('İmzalar: tutanağı düzenleyen ve şahitler çıktı üzerinde ıslak imza atar.'),
  ],
  onDoldur: (op) => ({ ekip_adi: op.ekipAdi || '' }),
});
