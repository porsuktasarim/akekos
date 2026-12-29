'use strict';
const { m, sec, satir, h, p, bitir } = require('../dsl');
const ekipler = [], diger = [];
for (let i = 1; i <= 16; i++) ekipler.push(satir(m(`e${i}_kimlik`, `${i}. ekip kimliği`, 1), m(`e${i}_ad`, 'Ekip adı', 2), m(`e${i}_yorum`, 'Yorumlar', 2)));
for (let i = 1; i <= 6; i++) diger.push(satir(m(`d${i}_ad`, `${i}. ad`, 1), m(`d${i}_tur`, 'Tür', 1), m(`d${i}_yorum`, 'Yorumlar', 2)));
module.exports = bitir({
  kod: 'ek14', ek: 'EK-14', baslik: 'Olay / Sektör Durum Raporu', cok: true,
  giris: 'Olayda veya sektörde operasyonları ve durumu özetlemek için kullanılan formdur.',
  duzen: [
    satir(sec('amac', '1–2 Bu formu kullanma amacı', { olay: 'Olay raporu', sektor: 'Sektör raporu' })),
    satir(m('sektor_kimlik', '3 Sektör kimliği', 1), m('sektor_ad', '4 Sektör adı', 2)),
    satir(m('bas_tarih', '5 Raporlama dönemi başlangıç tarihi', 1, { giris: 'tarih' }), m('bas_saat', '6 Başlangıç saati', 1, { giris: 'saat' }), m('bit_tarih', '7 Bitiş tarihi', 1, { giris: 'tarih' }), m('bit_saat', '8 Bitiş saati', 1, { giris: 'saat' })),
    h('Durum — bu raporlama dönemi'),
    satir(m('ekip_agir', '9 Ekip sayısı — ağır', 1, { giris: 'sayi' }), m('ekip_orta', 'Orta', 1, { giris: 'sayi' }), m('ekip_diger', 'Diğer', 1, { giris: 'sayi' })),
    satir(m('toplam_alan', '10 Tespit edilen toplam çalışma alanı sayısı', 1, { giris: 'sayi' })),
    satir(m('alan_toplam', '11 Çalışma alanı durumu — toplam', 1, { giris: 'sayi' }), m('alan_asr3', 'ASR 3', 1, { giris: 'sayi' }), m('alan_asr4', 'ASR 4', 1, { giris: 'sayi' }), m('alan_asr5', 'ASR 5', 1, { giris: 'sayi' })),
    satir(m('alan_aktif', '12 Şu an aktif çalışma alanı sayısı', 1, { giris: 'sayi' }), m('alan_bekleyen', '13 Beklemedeki çalışma alanı sayısı', 1, { giris: 'sayi' }), m('alan_biten', '14 Tamamlanmış çalışma alanı sayısı', 1, { giris: 'sayi' })),
    satir(m('kurtarilan_genel', '15 Kurtarılan afetzede — genel toplam', 1, { giris: 'sayi' }), m('kurtarilan_donem', '16 Kurtarılan afetzede — bu dönem', 1, { giris: 'sayi' })),
    satir(m('olu_genel', '17 Çıkarılan ölü afetzede — genel toplam', 1, { giris: 'sayi' }), m('olu_donem', 'Çıkarılan ölü — bu dönem', 1, { giris: 'sayi' })),
    satir(m('diger_faaliyet', '18 Diğer faaliyetler', 1, { giris: 'cok', h: 34 })),
    satir(m('emniyet', '19 Emniyet konuları', 1, { giris: 'cok', h: 34 })),
    satir(m('guvenlik', '20 Güvenlik durumu', 1, { giris: 'cok', h: 34 })),
    h('Planlama'),
    satir(m('sonraki_bas_tarih', '21 Sonraki dönem başlangıç tarihi', 1, { giris: 'tarih' }), m('sonraki_bas_saat', '22 Başlangıç saati', 1, { giris: 'saat' }), m('sonraki_bit_tarih', '23 Bitiş tarihi', 1, { giris: 'tarih' }), m('sonraki_bit_saat', '24 Bitiş saati', 1, { giris: 'saat' })),
    satir(m('amaclar', '25 Sonraki operasyon dönemi için amaçlar', 1, { giris: 'cok', h: 44 })),
    satir(m('ilave_agir', '26 İlave ekip ihtiyacı — ağır', 1, { giris: 'sayi' }), m('ilave_orta', 'Orta', 1, { giris: 'sayi' })),
    satir(m('kaynak_ihtiyac', '27 Başka kaynaklara ihtiyaç var mı?', 1, { giris: 'cok', h: 34 })),
    satir(m('uygun_kaynak', '28 Yeniden görevlendirilmek için uygun ekip veya kaynak var mı?', 1, { giris: 'cok', h: 34 })),
    satir(m('planlama_diger', '29 Planlamayla ilgili diğer konular', 1, { giris: 'cok', h: 34 })),
    satir(m('dolduran_isim', 'Formu dolduran — isim', 2), m('dolduran_unvan', 'Unvan / pozisyon', 1)),
    h('Şu anda olayda / sektörde olan ekipler'),
    p('Ekip kimliği: ülke kodu (AAA) ve ekip numarası.'),
    ...ekipler,
    h('Olaydaki / sektördeki diğer ekipler ve kaynaklar'),
    ...diger,
  ],
});
