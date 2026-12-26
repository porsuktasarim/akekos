'use strict';
/**
 * Akreditasyon — saf (veritabanından bağımsız) hesaplar: süre/durum, düzey karşılaştırma, üye uygunluğu, asgari üye sayısı.
 * Veritabanı kontrolleri utils/ekip.js'dedir.
 */
const GUN = 86400000;
const gunBasi = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
const utcGun = d => Date.UTC(new Date(d).getUTCFullYear(), new Date(d).getUTCMonth(), new Date(d).getUTCDate());
const tr = s => String(s || '').trim().toLocaleLowerCase('tr-TR');

/** Bitişe kalan gün (negatif = geçti); bitiş yoksa null */
function kalanGun(bitis, bugun = new Date()) {
  if (!bitis) return null;
  return Math.round((utcGun(bitis) - gunBasi(bugun)) / GUN);
}

/** Başlangıca yıl ekler (29 Şubat → yıl artınca ayın son günü). Dönüş: UTC Date */
function bitisOner(baslangic, yil) {
  const b = new Date(baslangic);
  if (isNaN(b)) return null;
  const y = b.getUTCFullYear() + yil, m = b.getUTCMonth(), g = b.getUTCDate();
  const d = new Date(Date.UTC(y, m, g));
  if (d.getUTCMonth() !== m) return new Date(Date.UTC(y, m + 1, 0));
  return d;
}

/**
 * Kaydın görünen durumu: aktif | yaklasiyor | doldu | askida | iptal | cekildi | kapali | pasif  (+ kalan gün)
 * "doldu" ve "yaklasiyor" yalnız durumu aktif olan kayıtlar için hesaplanır.
 */
function gorunen(a, uyariGun, bugun = new Date()) {
  const gun = kalanGun(a.bitis, bugun);
  if (a.aktif === false) return { durum: 'pasif', gun };
  if (a.durum === 'aktif') {
    if (gun !== null && gun < 0) return { durum: 'doldu', gun };
    if (gun !== null && gun <= uyariGun) return { durum: 'yaklasiyor', gun };
    return { durum: 'aktif', gun };
  }
  return { durum: a.durum, gun };
}

/** Etkin = çalışır durumda: aktif kayıt, durum aktif, süresi dolmamış */
const etkin = (a, bugun = new Date()) => !!a && a.aktif !== false && a.durum === 'aktif' && !(kalanGun(a.bitis, bugun) < 0);
/** Yerli = akreditasyon "yerini" tutan kayıt (aktif ya da askıda; süresi dolmuş olsa da yenilenene kadar yerini korur) */
const yerli = a => !!a && a.aktif !== false && (a.durum === 'aktif' || a.durum === 'askida');

const duzeyAdlari = alan => ((alan && alan.duzeyler) || []).map(d => (typeof d === 'string' ? d : d.ad));
const duzeyIndeks = (alan, ad) => duzeyAdlari(alan).findIndex(x => tr(x) === tr(ad));

/** Düzey denetimi açıksa kişinin düzeyi ekibin düzeyine eşit ya da üstü olmalıdır */
function duzeyUygun(alan, kisiDuzey, ekipDuzey) {
  if (!alan || !alan.duzeyDenetimi) return true;
  if (!duzeyAdlari(alan).length || !String(ekipDuzey || '').trim()) return true;
  const e = duzeyIndeks(alan, ekipDuzey), k = duzeyIndeks(alan, kisiDuzey);
  if (e < 0) return true;
  return k >= e;
}

/** Düzeyin asgari üye sayısı (tanımsızsa null) */
function asgariUye(alan, duzey) {
  const d = ((alan && alan.duzeyler) || []).find(x => typeof x !== 'string' && tr(x.ad) === tr(duzey));
  return d && d.asgariUye !== null && d.asgariUye !== undefined ? d.asgariUye : null;
}

/**
 * Bir kişi, akredite ekibe üye olabilir mi?
 *  ekipAkr: ekibin yerli akreditasyonu ({ hizmetAlani: <alan nesnesi>, duzey });  kisiAkrler: kişinin akreditasyonları (hizmetAlani id ya da nesne)
 * Dönüş: { ok: true } | { ok: false, neden: 'yok' | 'duzey' }   — ekip akredite değilse her zaman ok.
 */
function uyeUygunMu(ekipAkr, kisiAkrler, bugun = new Date()) {
  if (!ekipAkr) return { ok: true };
  const alan = ekipAkr.hizmetAlani, alanId = String(alan && alan._id ? alan._id : alan);
  const ayni = (kisiAkrler || []).filter(a => etkin(a, bugun) && String(a.hizmetAlani && a.hizmetAlani._id ? a.hizmetAlani._id : a.hizmetAlani) === alanId);
  if (!ayni.length) return { ok: false, neden: 'yok' };
  if (!ayni.some(a => duzeyUygun(alan, a.duzey, ekipAkr.duzey))) return { ok: false, neden: 'duzey' };
  return { ok: true };
}

module.exports = { GUN, kalanGun, bitisOner, gorunen, etkin, yerli, duzeyAdlari, duzeyIndeks, duzeyUygun, asgariUye, uyeUygunMu, tr };
