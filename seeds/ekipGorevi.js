const EkipGorevi = require('../models/EkipGorevi');

/** Ekip içi görevler (idempotent). Ekip Lideri bir alt birimde en çok 1 kişi olabilir; diğerlerinde sınır yoktur — hepsi Ayarlar › Ekip Görevleri'nden değiştirilir. */
const GOREVLER = [
  { ad: 'Ekip Lideri', enFazla: 1, sira: 10, yetki: 'yonet' },
  { ad: 'Ekip Lideri Yardımcısı', enFazla: null, sira: 20, yetki: 'duzenle' },
  { ad: 'Tim Lideri', enFazla: null, sira: 30, yetki: 'duzenle' },
  { ad: 'Üye', enFazla: null, sira: 40, yetki: 'yok' },
];

module.exports = async function seedEkipGorevi() {
  let n = 0;
  for (const g of GOREVLER) {
    if (await EkipGorevi.exists({ ad: g.ad })) {   // 3B göçü: yetki alanı hiç yazılmamış kayıtlara seed değeri verilir; sonra Ayarlar'dan değiştirilenlere dokunulmaz
      await EkipGorevi.collection.updateOne({ ad: g.ad, yetki: { $exists: false } }, { $set: { yetki: g.yetki } });
      continue;
    }
    await EkipGorevi.create(g); n++;
  }
  if (n) console.log(`[Seed] ${n} ekip görevi eklendi.`);
};
