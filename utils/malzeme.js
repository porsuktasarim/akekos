'use strict';
/** Sarf uyarıları ve ortak yardımcılar (sarf + aksesuar). */
const GUN = 86400000;
const SKT_UYARI_GUN = 60;

/** { dusuk: bool, skt: 'gecti'|'yaklasan'|null, tett: aynı } */
function sarfUyari(s, simdi = new Date()) {
  const durum = (tarih) => {
    if (!tarih) return null;
    const gun = Math.ceil((new Date(tarih) - simdi) / GUN);
    return gun < 0 ? 'gecti' : (gun <= SKT_UYARI_GUN ? 'yaklasan' : null);
  };
  return { dusuk: s.uyariEsigi > 0 && s.miktar <= s.uyariEsigi, skt: durum(s.skt), tett: durum(s.tett) };
}
function uyariVar(u) { return !!(u.dusuk || u.skt || u.tett); }

/** Sarf listesi "uyarı" süzgeci */
function sarfUyariFiltre(simdi = new Date()) {
  const sinir = new Date(simdi.getTime() + SKT_UYARI_GUN * GUN);
  return { $or: [
    { uyariEsigi: { $gt: 0 }, $expr: { $lte: ['$miktar', '$uyariEsigi'] } },
    { skt: { $ne: null, $lte: sinir } },
    { tett: { $ne: null, $lte: sinir } },
  ] };
}

/** Satır başına bir (ya da virgül/noktalı virgülle ayrılmış) kod listesi → dizi */
function kodListesi(v) {
  return [...new Set(String(v || '').split(/[\n;,]+/).map(x => x.trim()).filter(Boolean))];
}

module.exports = { SKT_UYARI_GUN, sarfUyari, uyariVar, sarfUyariFiltre, kodListesi };
