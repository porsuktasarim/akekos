'use strict';
const { m, sec, secim, satir, h, p, bitir } = require('../dsl');
const EH = ['Evet', 'Hayır'];
module.exports = bitir({
  kod: 'boo_kurulum', ek: 'BoO', baslik: 'Harekât Üssü (BoO) Kurulum Formu', afad: false, cok: false,
  giris: 'Harekât üssünün yeri, düzeni, güvenlik tedbirleri ve kuruluş zamanının kaydı.',
  duzen: [
    h('Yer ve zaman'),
    satir(m('ekip_adi', 'Ekip', 2), m('ussu_sorumlusu', 'Harekât üssü sorumlusu', 2)),
    satir(m('yer', 'Harekât üssü adresi / yer adı', 1, { giris: 'cok', h: 34 })),
    satir(m('gps_enlem', 'GPS — enlem (WGS84, ondalık)', 1), m('gps_boylam', 'GPS — boylam', 1), m('alan_m2', 'Kamp alanı (m²)', 1, { giris: 'sayi' })),
    satir(m('kurulus_tarihi', 'Kuruluşa başlama tarihi', 1, { giris: 'tarih' }), m('kurulus_saati', 'Saat', 1, { giris: 'saat' }), m('hazir_tarihi', 'Faal olma tarihi', 1, { giris: 'tarih' }), m('hazir_saati', 'Saat', 1, { giris: 'saat' })),
    h('Bölümler'),
    satir(sec('bolumler', 'Kurulan bölümler (işaretleyin)', { komuta: 'Komuta / yönetim', saglik: 'Sağlık çadırı', lojistik: 'Lojistik çadırı', yemekhane: 'Yemekhane', sanitasyon: 'Sanitasyon / dezenfeksiyon', telsiz: 'Haberleşme', dinlenme: 'Dinlenme çadırları', jenerator: 'Jeneratör alanı', sigara: 'Sigara alanı', park: 'Araç park alanı', atik: 'Atık alanı', tuvalet: 'Tuvalet / duş', brifing: 'Brifing alanı' }, { coklu: true })),
    h('Güvenlik ve emniyet'),
    satir(secim('serit', 'Güvenlik şeridi çekildi', EH), secim('nobet', 'Nöbet çizelgesi yapıldı', EH), secim('projektor', 'Gece projektörü kuruldu', EH)),
    satir(secim('ysc', 'YSC (yangın söndürme cihazı) yerleştirildi', EH), secim('giris_kayit', 'Giriş-çıkış kaydı başlatıldı', EH), secim('talimat', 'Talimatlar asıldı', EH)),
    satir(m('sigara_yeri', 'Sigara içme alanı yeri', 1), m('jenerator_sayisi', 'Jeneratör sayısı', 1, { giris: 'sayi' }), m('yakit', 'Yakıt deposu yeri', 1)),
    satir(m('not', 'Notlar', 1, { giris: 'cok', h: 60 })),
    satir(m('dolduran_isim', 'Formu dolduran — isim', 2), m('dolduran_unvan', 'Unvan / pozisyon', 1)),
  ],
  onDoldur: (k) => ({ ekip_adi: k.ekipAdi || '', yer: (k.depo && k.depo.adres) || '', gps_enlem: (k.depo && k.depo.enlem) || '', gps_boylam: (k.depo && k.depo.boylam) || '' }),
});
