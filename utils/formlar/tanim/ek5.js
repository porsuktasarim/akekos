'use strict';
const Y = require('../yardimci');
const kutu = (id, k, o = {}) => ({ id, giris: 'metin', k, hiza: 'orta', ...o });
module.exports = {
  kod: 'ek5', ek: 'EK-5', sablon: 'ek5-calisma-alani-triyaj.pdf', baslik: 'Çalışma Alanı Triyaj Formu', cok: true,
  alanlar: [
    kutu('calisma_alani', [135, 135, 202, 160]),
    kutu('gps_enlem', [337, 135, 456, 160], { beyazla: true, hiza: 'sol', boyut: 8 }),
    kutu('gps_boylam', [456, 135, 544, 160], { beyazla: true, hiza: 'sol', boyut: 8 }),
    { id: 'adres', giris: 'metin', k: [113, 160, 544, 188] },
    { id: 'sinir_aciklama', giris: 'metin', sonra: 'E4. Çalışma alanı sınırı açıklaması:' },
    { id: 'bina_kullanimi', giris: 'metin', k: [159, 211, 544, 232] },
    kutu('ekip_kodu', [113, 232, 159, 260], { beyazla: true }),
    kutu('ekip_no', [159, 232, 202, 260], { beyazla: true }),
    { id: 'tarih', giris: 'tarih', tur: 'parcali', kutular: [[284, 232, 337, 260], [337, 232, 398, 260]], parcala: Y.gunAy, beyazla: true },
    { id: 'saat', giris: 'saat', tur: 'parcali', kutular: [[456, 232, 499, 260], [499, 232, 544, 260]], parcala: Y.saatDk, beyazla: true },
    kutu('f4_onayli_canli', [337, 260, 398, 288]),
    kutu('f5_sure', [337, 288, 398, 315], { boyut: 8 }),
    kutu('f6_olasi_canli', [337, 315, 398, 353]),
    kutu('f7_olu', [337, 353, 398, 393]),
    kutu('f8_triyaj', [337, 393, 398, 424], { boyut: 14 }),
    { id: 'f9_yapi_malzemesi', giris: 'metin', k: [202, 424, 544, 452] },
    kutu('f10_yuz_olcumu', [135, 452, 223, 480], { beyazla: true }),
    kutu('f11_kat', [313, 452, 378, 480]),
    kutu('f12_bodrum', [523, 452, 544, 480]),
    { id: 'f13_cokme', giris: 'metin', k: [180, 480, 544, 506] },
    { id: 'f14_tehlike', giris: 'cok', tur: 'cok', k: [180, 506, 544, 546] },
    { id: 'f15_ihtiyac', giris: 'sec', tur: 'sec', coklu: true, secenekler: {
      a: { k: [180, 580, 202, 599] }, b: { k: [180, 599, 202, 619] }, c: { k: [180, 619, 202, 639] },
      d: { k: [180, 639, 202, 665] }, e: { k: [180, 665, 202, 689] }, f: { k: [180, 689, 202, 709] } } },
    { id: 'f15_detay', giris: 'cok', tur: 'cok', k: [206, 592, 540, 708] },
    { id: 'f16_not', giris: 'metin', sonra: 'F16. Diğer Notlar:' },
    { id: 'dolduran_isim', giris: 'metin', k: [180, 725, 337, 753] },
    { id: 'dolduran_unvan', giris: 'metin', k: [398, 725, 544, 753] },
  ],
  onDoldur: (op) => ({ ekip_kodu: op.ekipKodu || 'TUR', ekip_no: op.ekipNo || '' }),
};
