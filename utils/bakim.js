'use strict';
/**
 * Bakım tarihlerini kapalı, aktif bakım kayıtlarından yeniden hesaplar:
 * son bakım = en son kapatılan periyodik bakım/kalibrasyon (sonucu "uygun değil" olmayan);
 * sonraki bakım = son bakım + tipin bakım periyodu.
 * Ekipmanın hiç bakım kaydı yoksa elle girilmiş/içe aktarılmış tarihlere dokunulmaz.
 */
const Demirbase = require('../models/Demirbase');
const BakimKaydi = require('../models/BakimKaydi');

const SAYAC_TURLERI = ['periyodik', 'kalibrasyon'];

async function bakimTarihleriniYenile(id) {
  const d = await Demirbase.findById(id);
  if (!d) return;
  const son = await BakimKaydi.findOne({ demirbas: id, aktif: true, durum: 'kapali', tur: { $in: SAYAC_TURLERI }, sonuc: { $ne: 'uygun_degil' } })
    .sort({ kapanisTarihi: -1 }).lean();
  if (!son && !(await BakimKaydi.exists({ demirbas: id }))) return;
  d.sonBakimTarihi = son ? son.kapanisTarihi : null;
  d.sonraBakimTarihi = null;
  await d.bakimHesapla();
  await d.save();
}

module.exports = { bakimTarihleriniYenile, SAYAC_TURLERI };
