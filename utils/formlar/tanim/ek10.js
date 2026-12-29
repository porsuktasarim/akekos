'use strict';
const Y = require('../yardimci');
module.exports = {
  kod: 'ek10', ek: 'EK-10', sablon: 'ek10-afetzede-cikarma.pdf', baslik: 'Afetzede Çıkarma Formu', cok: true,
  alanlar: [
    { id: 'calisma_alani', giris: 'metin', k: [158, 156, 230, 188], hiza: 'orta' },
    { id: 'afetzede_no', giris: 'metin', k: [416, 160, 548, 191], hiza: 'orta' },
    { id: 'gps_enlem', giris: 'metin', k: [324, 243, 435, 257], boyut: 8 },
    { id: 'gps_boylam', giris: 'metin', k: [435, 243, 526, 257], boyut: 8 },
    { id: 'gps_diger_enlem', giris: 'metin', k: [324, 257, 435, 272], boyut: 8 },
    { id: 'gps_diger_boylam', giris: 'metin', k: [435, 257, 526, 272], boyut: 8 },
    { id: 'adres', giris: 'metin', k: [149, 280, 526, 296] },
    { id: 'ekip_kodu', giris: 'metin', k: [154, 307, 212, 323], hiza: 'orta' },
    { id: 'ekip_no', giris: 'metin', k: [212, 307, 283, 323], hiza: 'orta' },
    { id: 'cikarma_tarihi', giris: 'tarih', tur: 'parcali', kutular: [[154, 346, 212, 362], [212, 346, 283, 362]], parcala: Y.gunAy },
    { id: 'cikarma_saati', giris: 'saat', k: [464, 362, 534, 379], hiza: 'orta' },
    { id: 'diger_bilgi_v4', giris: 'cok', tur: 'cok', k: [41, 401, 534, 420] },
    { id: 'kat', giris: 'metin', k: [128, 449, 238, 466] },
    { id: 'pozisyon', giris: 'metin', k: [396, 461, 534, 480] },
    { id: 'seviye', giris: 'sec', tur: 'sec', secenekler: {
      yardim: { ara: 'Sadece yardım' }, hafif: { ara: 'Hafif moloz kaldırma' }, asr3: { ara: 'ASR3' }, asr4: { ara: 'ASR4' }, asr5: { ara: 'ASR5' } } },
    { id: 'sure', giris: 'metin', k: [258, 539, 324, 553], boyut: 8 },
    { id: 'durum', giris: 'sec', tur: 'sec', secenekler: { hayatta: { ara: 'Hayatta' }, olu: { ara: 'Ölü' } } },
    { id: 'yaralanma', giris: 'sec', tur: 'sec', secenekler: { yok: { ara: 'Yok' }, stabil: { ara: 'Stabil' }, kritik: { ara: 'Kritik' } } },
    { id: 'teslim_birim', giris: 'sec', tur: 'sec', secenekler: {
      halk: { ara: 'Halk/aile' }, ambulans: { ara: 'Ambulans' }, tibbi_ekip: { ara: 'Tıbbi ekip' }, saha_hastanesi: { ara: 'Saha hastanesi' },
      helikopter: { ara: 'Helikopter' }, hastane: { ara: 'Hastane' }, morg: { ara: 'Morg' }, diger: { ara: 'Diğer' } } },
    { id: 'teslim_adi', giris: 'cok', tur: 'cok', k: [47, 698, 525, 720] },
    { id: 'diger_bilgi_v13', giris: 'cok', tur: 'cok', k: [46, 749, 525, 767] },
    { id: 'dolduran_isim', giris: 'metin', k: [165, 782, 324, 802] },
    { id: 'dolduran_unvan', giris: 'metin', k: [435, 782, 526, 802] },
  ],
  onDoldur: (op) => ({ ekip_kodu: op.ekipKodu || 'TUR', ekip_no: op.ekipNo || '' }),
};
