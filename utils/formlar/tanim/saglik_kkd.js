'use strict';
const { m, secim, satir, h, p, bitir } = require('../dsl');
const EH = ['Var', 'Yok'];
const KALEMLER = ['Uyku tulumu - mat', 'Dizlik - dirseklik', 'Arama kurtarma kıyafeti', 'Enkaz tulumu - palaska', 'Kask', 'Bot', 'Eldiven', 'Koruyucu gözlük', 'Kulak tıkacı', '3\'ü 1 arada mont', 'Toz maskesi', 'Düdük', 'El feneri', 'Kafa feneri', 'Metre', 'Yağmurluk - panço', 'Uzun kollu tişört', 'Arama kurtarma pantolonu'];
const sat = KALEMLER.map((k, i) => satir(secim(`k${i + 1}_var`, `${i + 1}. ${k}`, EH, { g: 2 }), m(`k${i + 1}_adet`, 'Adet', 0.6, { giris: 'sayi' }), m(`k${i + 1}_not`, 'Açıklama', 2)));
module.exports = bitir({
  kod: 'saglik_kkd', ek: 'KONTROL', baslik: 'İntikal Öncesi Sağlık ve KKD Kontrol Formu', cok: true, afad: false,
  giris: 'İntikal öncesinde personelin görev için uygunluğunun ve kişisel koruyucu donanımının kontrolü. Her personel için ayrı form açılır.',
  duzen: [
    satir(m('ad', 'Adı soyadı', 2), m('tarih', 'Kontrol tarihi', 1, { giris: 'tarih' }), m('saat', 'Saat', 1, { giris: 'saat' })),
    h('Sağlık kontrolü'),
    satir(secim('uygun', 'Göreve çıkmasında sağlık yönünden engel yok', ['Evet', 'Hayır']), secim('ilac', 'Düzenli kullandığı ilaç / aşı eksiği bildirildi', ['Evet', 'Hayır', 'Yok'])),
    satir(m('ates', 'Ateş (°C)', 1), m('tansiyon', 'Tansiyon', 1), m('nabiz', 'Nabız', 1)),
    satir(m('saglik_not', 'Sağlık notu (varsa)', 1, { giris: 'cok', h: 40 })),
    h('KKD kontrolü'),
    p('Her kalem için var/yok işaretlenir; eksik ve arızalı kalemler açıklamada belirtilir.'),
    ...sat,
    satir(m('kontrol_eden', 'Kontrol eden — ad soyad', 2), m('kontrol_unvan', 'Görevi', 1)),
    p('Personel imzası: ______________________________        Kontrol eden imzası: ______________________________'),
  ],
});
