const EkipGorevi = require('../models/EkipGorevi');

/** Ekip içi görevler (idempotent). Ekip Lideri bir alt birimde en çok 1 kişi olabilir; diğerlerinde sınır yoktur — hepsi Ayarlar › Ekip Görevleri'nden değiştirilir. */
const GOREVLER = [
  { ad: 'Ekip Lideri', enFazla: 1, sira: 10 },
  { ad: 'Ekip Lideri Yardımcısı', enFazla: null, sira: 20 },
  { ad: 'Tim Lideri', enFazla: null, sira: 30 },
  { ad: 'Üye', enFazla: null, sira: 40 },
];

module.exports = async function seedEkipGorevi() {
  let n = 0;
  for (const g of GOREVLER) {
    if (await EkipGorevi.exists({ ad: g.ad })) continue;
    await EkipGorevi.create(g); n++;
  }
  if (n) console.log(`[Seed] ${n} ekip görevi eklendi.`);
};
