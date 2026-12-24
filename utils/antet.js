'use strict';
/** Çıktı antetindeki il müdürlüğü ve AKE tam adı (künye ile aynı kural): birimden yukarı çıkarak AKE'yi, onun üstünden il/bölge adını bulur. */
const Org = require('../models/Organization');
const BirimTuru = require('../models/BirimTuru');

async function baslikAdlari(orgId) {
  let ilAd = '', birimAd = '';
  if (!orgId) return { ilAd, birimAd };
  const hepsi = await Org.find().select('ad antetAdi kademe birimTuru ust').lean();
  const map = new Map(hepsi.map(o => [String(o._id), o]));
  const turMap = new Map((await BirimTuru.find().select('sonek').lean()).map(x => [String(x._id), x]));
  let a = map.get(String(orgId)), h = 0;
  if (!a) return { ilAd, birimAd };
  while (a && a.kademe !== 'ake' && h++ < 20) a = a.ust ? map.get(String(a.ust)) : null;
  birimAd = a ? Org.resmiAd(a, turMap) : (map.get(String(orgId)) || {}).ad || '';
  const c = a ? (a.ust ? map.get(String(a.ust)) : null) : null;
  if (c && c.kademe !== 'bakanlik') ilAd = Org.resmiAd(c, turMap);
  const tr = x => String(x || '').toLocaleLowerCase('tr-TR');
  if (ilAd && tr(birimAd).startsWith(tr(ilAd))) ilAd = '';
  return { ilAd, birimAd };
}

module.exports = { baslikAdlari };
