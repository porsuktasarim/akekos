'use strict';
/**
 * Açılışta bir kez çalışır (idempotent): eski biçimdeki barkodları
 * <birim slug>-XXXXX biçimine çevirir. QR, etiket ve NFC/RFID adresi barkoddan
 * türetildiği için kendiliğinden güncellenir. Biçimi tanınmayan (elle girilmiş)
 * barkodlara dokunulmaz.
 */
const Demirbase = require('../models/Demirbase');
const { generateBarcode, prefixOf, convertOld } = require('./barcode');

module.exports = async function barkodGoc() {
  const liste = await Demirbase.find({ barkod: /^[A-Z0-9]+-\d{8}-[A-Z0-9]{5}$/ })
    .populate('orgId', 'slug').select('barkod orgId');
  let n = 0;
  for (const d of liste) {
    const org = d.orgId;
    let yeni = convertOld(d.barkod, org);
    if (!yeni) continue;
    while (await Demirbase.exists({ barkod: yeni, _id: { $ne: d._id } })) yeni = generateBarcode(prefixOf(org));
    await Demirbase.updateOne({ _id: d._id }, { $set: { barkod: yeni } });
    n++;
  }
  if (n) console.log(`[Göç] ${n} barkod yeni biçime çevrildi.`);
};
