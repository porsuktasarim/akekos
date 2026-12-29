'use strict';
const { m, satir, h, bitir } = require('../dsl');
module.exports = bitir({
  kod: 'ek18', ek: 'EK-18', baslik: 'Seferberliğin Sonlandırılması Formu', cok: false,
  giris: 'Kentsel Arama Kurtarma Ekibinin seferberliğin sonlandırılmasına ilişkin bilgilerini içeren, Afet ve Acil Durum Yönetim Merkezine / Arama Kurtarma Koordinasyon Merkezine teslim edilecek formdur.',
  duzen: [
    satir(m('ekip_kodu', 'A1. Ekip kimliği — ülke kodu (AAA)', 1), m('ekip_no', 'A1. Ekip kimliği — ekip no', 1)),
    satir(m('ekip_adi', 'A2. Ekip adı')),
    h('Ayrılış bilgileri'),
    satir(m('ayrilis_tarihi', 'A3. Tarih [GG-AAA]', 1, { giris: 'tarih' }), m('ayrilis_saati', 'V3. Saat [sa:dk]', 1, { giris: 'saat' })),
    satir(m('ayrilma_noktasi', 'A5. Ayrılma noktası', 1), m('ulasim', 'A6. Ulaşım / uçuş bilgisi', 1)),
    h('Ekip bilgileri'),
    satir(m('sayi', 'B1. Sayı', 1, { giris: 'sayi' }), m('kopek', 'B2. Köpek sayısı', 1, { giris: 'sayi' })),
    satir(m('donanim_ton', 'B3. Donanım (ton)', 1), m('donanim_m3', 'B4. Donanım (m³)', 1)),
    h('Özel talepler'),
    satir(m('zemin', 'C1. Zemin ihtiyacı')),
    satir(m('yukleme', 'C2. Yükleme / boşaltma ihtiyacı')),
    satir(m('konaklama', 'C3. Ayrılış noktasında konaklama ihtiyacı')),
    satir(m('diger', 'D1. Diğer bilgiler', 1, { giris: 'cok', h: 90 })),
    satir(m('dolduran_isim', 'Formu dolduran — isim', 2), m('dolduran_unvan', 'Konum / pozisyon', 1), m('dolduran_tarih', 'Tarih', 1, { giris: 'tarih' })),
  ],
  onDoldur: (op) => ({ ekip_kodu: op.ekipKodu || 'TUR', ekip_no: op.ekipNo || '', ekip_adi: op.ekipAdi || '' }),
});
