'use strict';
/**
 * Eğitim kuralları (saf hesaplar): gerekli eğitimler, durum özeti, belge kontrol listesiyle eşleme.
 *  • Bir kişinin "gerekli" eğitimleri: zorunlu işaretli türler (iç personel) + yerli (aktif/askıda) kişisel akreditasyonlarının
 *    hizmet alanı/düzeyinde tanımlı gerekli eğitimler.
 *  • Durum hesabı belge takibiyle aynıdır (utils/belge.js ozet): eksik | bekliyor | gecmis | yaklasiyor | tamam | yok.
 */
const B = require('./belge');

const SAGLANMIS = ['tamam', 'yaklasiyor', 'bekliyor'];   // geçerli kayıt var (dosya beklense de sayılır)
const idOf = x => String(x && x._id ? x._id : x);

/** Düzeyin gerekli eğitim id'leri */
function duzeyGerekli(alan, duzey) {
  const d = ((alan && alan.duzeyler) || []).find(x => (typeof x === 'string' ? x : x.ad) === duzey);
  return d && typeof d !== 'string' ? (d.gerekliEgitimler || []).map(idOf) : [];
}

/** Kişisel akreditasyonlardan gerekli eğitimler: Map(türId → ["Alan · Düzey", ...]) — yalnız yerli kayıtlar */
function gerekliHarita(akrler) {
  const m = new Map();
  for (const a of akrler || []) {
    if (a.aktif === false || !['aktif', 'askida'].includes(a.durum) || !a.hizmetAlani) continue;
    const etiket = a.duzey ? `${a.hizmetAlani.ad} · ${a.duzey}` : a.hizmetAlani.ad;
    for (const id of duzeyGerekli(a.hizmetAlani, a.duzey)) { if (!m.has(id)) m.set(id, []); m.get(id).push(etiket); }
  }
  return m;
}

/**
 * Kişinin eğitim durumu satırları. turler: aktif eğitim türleri (lean); kayitlar: kişinin aktif PersonelEgitim kayıtları;
 * gerekli: gerekliHarita çıktısı; zorunluGecerli: türün zorunluluğu bu kişiye uygulanır mı (iç personel).
 * Dönüş: B.ozet çıktısı; her satıra zorunlu (true/false) ve akr (gerekli kıldığı akreditasyon etiketleri) eklenir.
 */
function ozet(turler, kayitlar, gerekli, zorunluGecerli, uyariGun, bugun = new Date()) {
  const liste = turler.map(t => ({ ...t, zorunlu: (!!t.zorunlu && zorunluGecerli) || gerekli.has(idOf(t)) }));
  const o = B.ozet(liste, kayitlar, uyariGun, bugun);
  const zor = new Set(turler.filter(x => x.zorunlu && zorunluGecerli).map(idOf));
  o.satirlar.forEach(s => { s.zorunlu = zor.has(idOf(s.tur)); s.akr = gerekli.get(idOf(s.tur)) || []; });
  return o;
}

/** Düzeyin gerekli eğitimlerinden eksik olanlar: [{tur, durum}] — durum eksik | gecmis */
function eksikler(alan, duzey, turMap, kayitlar, uyariGun, bugun = new Date()) {
  const idler = duzeyGerekli(alan, duzey).filter(id => turMap.has(id));
  if (!idler.length) return [];
  const turler = idler.map(id => ({ ...turMap.get(id), zorunlu: true }));
  return B.ozet(turler, kayitlar, uyariGun, bugun).satirlar.filter(s => !SAGLANMIS.includes(s.durum)).map(s => ({ tur: s.tur, durum: s.durum }));
}

/** Düzeyin gerekli eğitimlerinin durumu (hepsi): [{tur, durum}] */
function durumlar(alan, duzey, turMap, kayitlar, uyariGun, bugun = new Date()) {
  const idler = duzeyGerekli(alan, duzey).filter(id => turMap.has(id));
  const turler = idler.map(id => ({ ...turMap.get(id), zorunlu: true }));
  return B.ozet(turler, kayitlar, uyariGun, bugun).satirlar.map(s => ({ tur: s.tur, durum: s.durum }));
}

/**
 * Eğitim kayıtlarını belge kontrol listesi için sahte belge kayıtlarına çevirir (yalnız türü bir belge türüne bağlı olanlar).
 * Dönüş kayıtları PersonelBelge gibi okunur; _egitim: true ile ayırt edilir (bağlantılar eğitim sayfalarına gider).
 */
function belgeKayitlari(kayitlar, turMap) {
  const out = [];
  for (const e of kayitlar || []) {
    if (e.aktif === false) continue;
    const t = turMap.get(idOf(e.tur));
    if (!t || !t.belgeTuru) continue;
    out.push({ _id: e._id, personel: e.personel, tur: idOf(t.belgeTuru), baslik: t.ad, belgeNo: e.belgeNo || '', verilisTarihi: e.tarih, gecerlilik: e.gecerlilik, uygunluk: '', dosyalar: e.dosyalar || [], aktif: true, _egitim: true });
  }
  return out;
}

module.exports = { SAGLANMIS, idOf, duzeyGerekli, gerekliHarita, ozet, eksikler, durumlar, belgeKayitlari };
