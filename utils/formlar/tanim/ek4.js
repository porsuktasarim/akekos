'use strict';
const { m, secim, satir, h, p, bitir } = require('../dsl');
const S = 8; // sonuç satırı
const sonuc = [];
for (let i = 1; i <= S; i++) {
  sonuc.push(h(`Sonuç ${i}`));
  sonuc.push(satir(m(`s${i}_kimlik`, 'Çalışma alanı kimliği', 1), m(`s${i}_kullanim`, 'Binanın kullanımı', 1), m(`s${i}_koordinat`, 'Koordinatlar', 1.4), m(`s${i}_yapi`, 'Yapı türü', 1)));
  sonuc.push(satir(m(`s${i}_hasar`, 'Hasarın derecesi', 1), m(`s${i}_zemin`, 'Zemin planı', 1), m(`s${i}_yeralti`, 'Yer altı', 1), m(`s${i}_stabilite`, 'Katlar / stabilite / çukurlar', 1.4), m(`s${i}_erisim`, 'Erişim', 1)));
  sonuc.push(satir(m(`s${i}_afetzede`, 'Olası afetzede sayısı', 1, { giris: 'sayi' }), m(`s${i}_triyaj`, 'Triyaj kategorisi', 1), m(`s${i}_asr`, 'ASR seviyesi (1–5)', 1), m(`s${i}_oncelik`, 'Öncelik', 1)));
}
module.exports = bitir({
  kod: 'ek4', ek: 'EK-4', baslik: 'Sektör Değerlendirmesi — Çalışma Alanı Sonuçları', cok: true,
  giris: 'Sektör değerlendirmesi sırasında tespit edilen çalışma alanlarının sonuçlarını özetlemek için kullanılan formdur.',
  duzen: [
    satir(m('sektor', 'Sektör', 1), m('ekip_kodu', 'Ekip kimliği — ülke kodu', 0.7), m('ekip_no', 'Ekip no', 0.9), m('tarih', 'Tarih', 1, { giris: 'tarih' })),
    p('Kodlar — Kullanım: T Restoran/bar, U Apartman/otel, V Ofis/idari, W Okul, Y Fabrika/sanayi, Z Hastane/huzurevi/ev. Yapı: A tuğla/beton tavan, B donatılı beton, C prefabrik, D tuğla/ahşap tavan, E donatılı beton duvar, F doğal taş/kerpiç, G çelik. Hasar: 0 yok, 1 orta, 2 çok ağır, 3 göçmüş. Zemin planı: S kare, R dikdörtgen, A açılı, C karmaşık. Yer altı: S yumuşak, H sertleştirilmiş, R kayalık, N gömülü.'),
    ...sonuc,
    satir(m('dolduran_isim', 'Formu dolduran — isim', 2), m('dolduran_unvan', 'Unvan / pozisyon', 1)),
  ],
  onDoldur: (op) => ({ ekip_kodu: op.ekipKodu || 'TUR', ekip_no: op.ekipNo || '', sektor: op.gorevSektorleri || '' }),
});
