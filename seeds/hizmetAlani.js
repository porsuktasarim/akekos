const HizmetAlani = require('../models/HizmetAlani');

/**
 * Göç (idempotent): eski kayıtlarda düzeyler yalnız ad dizisiydi (["hafif","orta"]); yeni biçim { ad, asgariUye } nesnesidir.
 * Ham koleksiyon üzerinden çevrilir; girilmiş düzeyler korunur, asgari üye sayısı boş kalır (Ayarlar'dan girilir).
 */
module.exports = async function seedHizmetAlani() {
  const col = HizmetAlani.collection;
  const eskiler = await col.find({ duzeyler: { $elemMatch: { $type: 'string' } } }).toArray();
  for (const x of eskiler) {
    const duzeyler = (x.duzeyler || []).map(d => (typeof d === 'string' ? { ad: d, asgariUye: null } : d)).filter(d => d && d.ad);
    await col.updateOne({ _id: x._id }, { $set: { duzeyler } });
  }
  if (eskiler.length) console.log(`[Seed] ${eskiler.length} hizmet alanının düzeyleri yeni biçime çevrildi.`);
};
