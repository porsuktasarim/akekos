'use strict';
const { m, satir, h, p, bitir } = require('../dsl');
const k = (id, e) => satir(m(id, e, 1, { giris: 'cok', h: 30 }));
module.exports = bitir({
  kod: 'etkilenen', ek: 'EK', baslik: 'Etkilenen Bölge Bilgisi', cok: false,
  giris: 'Referans bilgileri oluşturmak için etkilenen bölgenin araştırılmasında kullanılan şablondur.',
  duzen: [
    h('Afet olayı bilgisi'),
    satir(m('afet_turu', '1 Afet türü', 1), m('bolge', '2 Etkilenen bölge', 2)),
    satir(m('olay_tarihi', '3 Olay tarihi', 1, { giris: 'tarih' }), m('olay_saati', '4 Olayın yerel saati', 1, { giris: 'saat' }), m('olcek', '5 Ölçek / büyüklük', 1)),
    k('ilk_raporlar', '6 İlk raporlar'),
    h('Emniyet ve güvenlik'),
    k('emniyet', '7 Emniyetle ilgili konular'), k('guvenlik', '8 Güvenlik durumu'),
    h('Etkilenen bölgeyle ilgili temel bilgiler'),
    satir(m('il', '9 İl', 1), m('ilce', '10 İlçe', 1), m('tel_kodu', '12 Telefon kodu', 1), m('nufus', '13 Nüfus büyüklüğü', 1)),
    k('kultur', '11 Kültürel bilgiler'), k('demografi', '14 Demografik bilgiler'),
    h('Peyzaj açıklaması'),
    satir(m('ova_dag', '22 Ova / dağlık', 1), m('orman', '23 Orman / çorak', 1), m('kentsel', '24 Kentsel / kırsal', 1)),
    h('Hâkim bina özellikleri'),
    satir(m('yapi_turu', '25 Yapı türü', 1), m('yapi_buyukluk', '26 Büyüklüğü', 1)),
    h('İklim'),
    k('iklim', '27 İklim bilgisi'), k('hava', '28 Hava tahmini'),
    h('Kritik altyapı durumu'),
    satir(m('havalimani', '29 Havalimanları', 1), m('liman', '30 Limanlar', 1)),
    satir(m('yollar', '31 Karayolları / demiryolları', 1), m('koprul', '32 Köprüler', 1)),
    satir(m('elektrik', '33 Elektrik üretimi', 1), m('su', '34 İçme suyu kaynakları', 1)),
    satir(m('dolduran_isim', 'Formu dolduran — isim', 2), m('dolduran_unvan', 'Unvan / pozisyon', 1)),
  ],
  onDoldur: (op) => ({ afet_turu: op.afetTuru || '', bolge: op.bolge || '', olay_tarihi: op.olayTarihi || '', olay_saati: op.olaySaati || '' }),
});
