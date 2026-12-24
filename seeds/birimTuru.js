/**
 * Birim türleri seed'i — idempotent: yalnız eksik kodları ekler, kullanıcının düzenlemelerini ezmez.
 * Ayrıca türü olmayan eski organizasyon kayıtlarını (kademe/tur alanlarına göre) türlere bağlar.
 */
const BirimTuru = require('../models/BirimTuru');
const Org = require('../models/Organization');

const VARSAYILAN = [
  { kod: 'bakanlik', ad: 'Bakanlık', rol: 'bakanlik', sistem: true, sira: 1, ust: [] },
  { kod: 'genel_mudurluk', ad: 'Genel Müdürlük', sonek: 'Genel Müdürlüğü', sira: 10, ust: ['bakanlik'],
    uyari: '“Genel Müdürlüğü” öncesini yazınız (ör. Devlet Su İşleri).' },
  { kod: 'il_mudurlukleri', ad: 'İl Müdürlükleri', sira: 11, ust: ['bakanlik'],
    uyari: 'İl müdürlüklerini bir arada tutan üst kayıttır; adı “İl Müdürlükleri” olarak bırakınız.' },
  { kod: 'il', ad: 'İl', sonek: 'İl Tarım ve Orman Müdürlüğü', sira: 20, ust: ['il_mudurlukleri'],
    uyari: 'Yalnız il adını yazınız (ör. İstanbul); “İl Tarım ve Orman Müdürlüğü” otomatik eklenir.' },
  { kod: 'bolge', ad: 'Bölge', sonek: 'Bölge Müdürlüğü', sira: 21, ust: ['genel_mudurluk'],
    uyari: '“Bölge Müdürlüğü” öncesini yazınız (ör. DSİ 1.).' },
  { kod: 'enstitu', ad: 'Enstitü', sonek: 'Enstitü Müdürlüğü', sira: 22, ust: ['bakanlik', 'genel_mudurluk'],
    uyari: '“Enstitü Müdürlüğü” öncesini yazınız (ör. Trakya Tarımsal Araştırma).' },
  { kod: 'ake', ad: 'AKE (Arama Kurtarma Ekibi)', sonek: 'Arama Kurtarma Ekibi', rol: 'ake', sistem: true, sira: 90,
    ust: ['il', 'bolge', 'enstitu'], uyari: 'Yalnız ekip adını yazınız (ör. İSTAR); “Arama Kurtarma Ekibi” otomatik eklenir.' },
  { kod: 'alt_birim', ad: 'Alt Birim', rol: 'alt_birim', sistem: true, sira: 95, ust: ['ake'] },
];

async function seedBirimTurleri() {
  const byKod = {};
  for (const d of await BirimTuru.find()) byKod[d.kod] = d;
  // Liste sırası, üst türlerin önce oluşmasını sağlar
  for (const v of VARSAYILAN) {
    if (byKod[v.kod]) continue;
    byKod[v.kod] = await BirimTuru.create({ ...v, ust: v.ust.map(k => byKod[k]._id) });
  }
  // Eski kayıtları türlere bağla
  const bagla = async (filtre, kod) => { await Org.updateMany({ ...filtre, birimTuru: { $in: [null, undefined] } }, { $set: { birimTuru: byKod[kod]._id } }); };
  await bagla({ kademe: 'bakanlik' }, 'bakanlik');
  await bagla({ kademe: 'tasra', tur: 'genel_mudurluk' }, 'genel_mudurluk');
  await bagla({ kademe: 'tasra', tur: 'enstitu' }, 'enstitu');
  await bagla({ kademe: 'tasra' }, 'il_mudurlukleri');
  await bagla({ kademe: 'il_bolge', tur: 'bolge' }, 'bolge');
  await bagla({ kademe: 'il_bolge', tur: 'enstitu' }, 'enstitu');
  await bagla({ kademe: 'il_bolge' }, 'il');
  await bagla({ kademe: 'ake' }, 'ake');
  await bagla({ kademe: 'alt_birim' }, 'alt_birim');
}

module.exports = seedBirimTurleri;
