'use strict';
const { m, secim, satir, h, sec, bitir } = require('../dsl');
const EH = ['Evet', 'Hayır'];
module.exports = bitir({
  kod: 'ek3', ek: 'EK-3', baslik: 'Ekip Bilgi Formu', cok: false,
  giris: 'Afet ve Acil Durum Yönetim Merkezine / Arama Kurtarma Koordinasyon Merkezine teslim edilecek ekip bilgileridir.',
  duzen: [
    h('Ekip bilgisi'),
    satir(m('ekip_adi', 'A.1 Ekibin adı', 2), m('kisi', 'A.2 Kişi sayısı', 1, { giris: 'sayi' }), m('kopek', 'A.3 Köpek sayısı', 1, { giris: 'sayi' })),
    satir(sec('ekip_turu', 'A.4 Ekip türü (müdahale etme)', { temel: 'Temel', hafif: 'Hafif', orta: 'Orta', agir: 'Ağır' })),
    satir(secim('teknik_arama', 'A.5 Teknik arama', EH), secim('kopekle_arama', 'A.6 Köpekle arama', EH), secim('kurtarma', 'A.7 Kurtarma', EH)),
    satir(secim('tibbi', 'A.8 Tıbbi', EH), secim('thm', 'A.9 Tehlikeli madde tespit', EH), secim('muhendis', 'A.10 Yapı mühendisleri', EH)),
    satir(m('diger_kabiliyet', 'A.11 Diğer kabiliyetler', 1, { giris: 'cok', h: 34 })),
    satir(m('su_gun', 'A.12 Kendine yeterlilik — su (gün)', 1, { giris: 'sayi' }), m('gida_gun', 'A.13 Gıda (gün)', 1, { giris: 'sayi' })),
    satir(m('varis_tarihi', 'A.14 Beklenen varış tarihi', 1, { giris: 'tarih' }), m('varis_saati', 'A.15 Beklenen varış saati', 1, { giris: 'saat' })),
    satir(m('varis_noktasi', 'A.16 Varış noktası', 1), m('arac_turu', 'A.17 Hava aracı türü', 1)),
    h('Destek gereksinimleri — ulaşım'),
    satir(m('b_kisi', 'B.1 Kişi (sayı)', 1, { giris: 'sayi' }), m('b_kopek', 'B.2 Köpek (sayı)', 1, { giris: 'sayi' }), m('b_ton', 'B.3 Donanım (ton)', 1), m('b_m3', 'B.4 Donanım (m³)', 1)),
    h('İkmaller'),
    satir(m('benzin', 'B.5 Benzin (günlük litre)', 1), m('dizel', 'B.6 Dizel (günlük litre)', 1)),
    satir(m('oksijen', 'B.7 Kesme gazı — oksijen (sayı / ebat)', 1), m('propan', 'Propan (sayı / ebat)', 1), m('asetilen', 'Asetilen (sayı / ebat)', 1)),
    satir(m('tibbi_oksijen', 'B.8 Tıbbi oksijen (sayı / ebat)', 1), m('ussu_m2', 'B.9 Harekât üssü yer gereksinimi (m²)', 1)),
    satir(m('lojistik_diger', 'B.10 Diğer tüm lojistik ihtiyaçlar', 1, { giris: 'cok', h: 34 })),
    h('İrtibat kişileri'),
    satir(m('i1_ad', 'C.1 1. irtibat kişisinin adı', 1), m('i1_cep', 'C.2 Cep telefonu', 1), m('i1_uydu', 'C.3 Uydu telefonu', 1), m('i1_eposta', 'C.4 E-posta', 1.4), m('i1_cagri', 'Telsiz çağrı kodu', 0.9)),
    satir(m('i2_ad', 'C.5 2. irtibat kişisinin adı', 1), m('i2_cep', 'C.6 Cep telefonu', 1), m('i2_uydu', 'C.7 Uydu telefonu', 1), m('i2_eposta', 'C.8 E-posta', 1.4), m('i2_cagri', 'Telsiz çağrı kodu', 0.9)),
    satir(m('ussu_adres', 'C.9 Harekât üssü adresi', 1, { giris: 'cok', h: 34 })),
    satir(m('frekans', 'C.10 Telsiz frekansı (MHz)', 1), m('ussu_enlem', 'C.11 Harekât üssü GPS — enlem (WGS84, ondalık)', 1), m('ussu_boylam', 'Boylam', 1)),
    satir(m('dolduran_isim', 'Formu dolduran — isim', 2), m('dolduran_unvan', 'Unvan / pozisyon', 1), m('dolduran_tarih', 'Tarih', 1, { giris: 'tarih' })),
  ],
  // kaynak: formKaynagi + operasyon kaydından (routes/operations.js ekKaynak) gelen kadro, depo ve akreditasyon bilgileri
  onDoldur: (k) => ({
    ekip_adi: k.ekipAdi || '', kisi: k.kisiSayisi ? String(k.kisiSayisi) : '', ekip_turu: k.ekipTuru || 'temel',
    ussu_adres: (k.depo && k.depo.adres) || '', ussu_enlem: (k.depo && k.depo.enlem) || '', ussu_boylam: (k.depo && k.depo.boylam) || '',
    i1_ad: (k.irt1 && k.irt1.ad) || '', i1_cep: (k.irt1 && k.irt1.tel) || '', i1_cagri: (k.irt1 && k.irt1.cagri) || '',
    i2_ad: (k.irt2 && k.irt2.ad) || '', i2_cep: (k.irt2 && k.irt2.tel) || '', i2_cagri: (k.irt2 && k.irt2.cagri) || '',
  }),
});
