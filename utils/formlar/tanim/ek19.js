'use strict';
module.exports = {
  kod: 'ek19', ek: 'EK-19', sablon: 'ek19-gorev-ozeti.pdf', baslik: 'Görev Özeti Formu', cok: false,
  alanlar: [
    { id: 'ekip_adi', giris: 'metin', sonra: 'Ekibin Adı:' },
    { id: 'irtibat_adi', giris: 'metin', sonra: 'Adı:', n: 1, sinir: 'Telefon:' },
    { id: 'irtibat_telefon', giris: 'metin', sonra: 'Telefon:' },
    { id: 'irtibat_eposta', giris: 'metin', sonra: 'E-mail:' },
    { id: 'irtibat_faks', giris: 'metin', sonra: 'Faks:' },
    { id: 'varis', giris: 'metin', sonra: 'Varış tarihi ve saati:' },
    { id: 'ayrilis', giris: 'metin', sonra: 'Ayrılış tarihi ve saati:' },
    { id: 'sektorler', giris: 'cok', tur: 'cok', k: [64, 452, 531, 560] },
    { id: 'canli', giris: 'sayi', k: [298.5, 646.7, 530.4, 661.7], hiza: 'orta' },
    { id: 'olu', giris: 'sayi', k: [298.5, 661.7, 530.4, 676.6], hiza: 'orta' },
  ],
  onDoldur: (op) => ({ ekip_adi: op.ekipAdi || '', varis: op.varisMetni || '', ayrilis: op.ayrilisMetni || '', sektorler: op.gorevSektorleri || '' }),
};
