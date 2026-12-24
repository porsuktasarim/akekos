/**
 * KKD kalemleri seed'i — "Malzeme Zimmet ve Taahhüt Tutanağı" listesi (okuma sırasıyla). Idempotent: yalnız eksik adları ekler,
 * düzenlenmiş kayıtlara (beden, sıra, pasiflik) dokunmaz. Bedenler bilerek boş gelir; Ayarlar > KKD Kalemleri'nden girilir.
 */
const KkdKalemi = require('../models/KkdKalemi');

const KALEMLER = [
  'Kask', 'Düdük', '3 in 1 Mont', 'Şerit Metre', 'Bot', 'Tulum', 'Pantolon', 'Kulaklık (Kask için)',
  'El Feneri', 'İp Eldiveni', 'Kafa Lambası', 'Dizlik-Dirseklik', 'Tişört (Uzun Kol)', 'Koruyucu Gözlük',
  'Tişört (Kısa Kol)', 'Palaska', 'Çanta (Büyük)', 'Yağmurluk', 'Çanta (Küçük)', 'Çizme',
  'Uyku Tulumu', 'Mat', 'Şapka', 'Bere', 'Bandana',
];

module.exports = async function seedKkdKalemleri() {
  for (let i = 0; i < KALEMLER.length; i++) {
    if (!(await KkdKalemi.exists({ ad: KALEMLER[i] }))) await KkdKalemi.create({ ad: KALEMLER[i], sira: (i + 1) * 10 });
  }
};
