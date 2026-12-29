'use strict';
const { m, sec, satir, h, p, bitir } = require('../dsl');
module.exports = bitir({
  kod: 'ek10', ek: 'EK-10', baslik: 'Afetzede Çıkarma Formu', cok: true,
  giris: 'Çıkarılan tüm afetzedeler hakkında, verilen talimata göre Afet ve Acil Durum Yönetim Merkezine / Arama Kurtarma Koordinasyon Merkezine teslim edilecek temel bilgileri toplamak için kullanılan formdur.',
  duzen: [
    satir(m('calisma_alani', 'E.1 Çalışma Alanı', 1), m('afetzede_no', 'V1. Afetzede Numarası', 1)),
    p('Çalışma Alanı Kimliği ve Afetzede Numarasının birleşimi, afetzedeleri kaydetmek ve takip etmek için afetzedeye özel numara oluşturur.'),
    satir(m('gps_enlem', 'E2. Afetzede konumunun GPS koordinatları — ondalık format (enlem)', 1), m('gps_boylam', 'E2. Ondalık format (boylam)', 1)),
    satir(m('gps_diger_enlem', 'E2. GPS koordinatları — diğer format (1. değer)', 1), m('gps_diger_boylam', 'E2. Diğer format (2. değer)', 1)),
    satir(m('adres', 'E.3 Sokak adresi')),
    satir(m('ekip_kodu', 'G3. Ekip kimliği — ülke kodu (AAA)', 1), m('ekip_no', 'G3. Ekip kimliği — ekip no', 1), m('cikarma_tarihi', 'V2. Çıkarma tarihi', 1, { giris: 'tarih' }), m('cikarma_saati', 'V3. Çıkarma saati (sa:dk)', 1, { giris: 'saat' })),
    satir(m('diger_bilgi_v4', 'V4. Afetzedeyle ilgili diğer bilgiler; yalnızca AADYM talep ederse (ör. isim, uyruk, cinsiyet, yaş)', 1, { giris: 'cok', h: 44 })),
    h('Afetzedenin konumu'),
    satir(m('kat', 'V5. Kat seviyesi', 1), m('pozisyon', 'V6. Yapıdaki pozisyonu', 1)),
    satir(sec('seviye', 'V7. Afetzedeyi çıkarmak için gerekli çalışma seviyesi (x ile işaretleyin)', { yardim: 'Sadece yardım', hafif: 'Hafif moloz kaldırma', asr3: 'ASR3', asr4: 'ASR4', asr5: 'ASR5' })),
    satir(m('sure', 'V8. Çıkarmada geçen toplam süre', 1), sec('durum', 'V9. Afetzedenin durumu', { hayatta: 'Hayatta', olu: 'Ölü' }), sec('yaralanma', 'V10. Afetzededeki sakatlanmalar', { yok: 'Yok', stabil: 'Stabil', kritik: 'Kritik' })),
    satir(sec('teslim_birim', 'V11. Afetzedenin teslim edildiği birim', { halk: 'Halk/aile', ambulans: 'Ambulans', tibbi_ekip: 'Tıbbi ekip', saha_hastanesi: 'Saha hastanesi', helikopter: 'Helikopter', hastane: 'Hastane', morg: 'Morg', diger: 'Diğer' })),
    satir(m('teslim_adi', 'V12. Afetzedenin teslim edildiği birimin adı ve irtibat bilgileri', 1, { giris: 'cok', h: 40 })),
    satir(m('diger_bilgi_v13', 'V13. Diğer bilgiler (örneğin, afetzedenin çıkarılmasında görev alan diğer ekipler)', 1, { giris: 'cok', h: 40 })),
    satir(m('dolduran_isim', 'Formu dolduran — isim', 2), m('dolduran_unvan', 'Unvan / pozisyon', 1)),
  ],
  onDoldur: (op) => ({ ekip_kodu: op.ekipKodu || 'TUR', ekip_no: op.ekipNo || '' }),
});
