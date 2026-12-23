'use strict';
/**
 * TCMB gösterge kurları (https://www.tcmb.gov.tr/kurlar/YYYYMM/DDMMYYYY.xml)
 * Döviz Alış kuru kullanılır. Hafta sonu ve resmî tatilde yayın olmadığından
 * verilen tarihten geriye doğru en yakın yayın gününe gidilir.
 */
const t = require('../lang/tr');

const cache = new Map();           // 'YYYY-MM-DD' → { USD, EUR, tarih }
const MAX_GERI = 10;               // en fazla kaç gün geriye bakılır

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

function urlFor(d) {
  return `https://www.tcmb.gov.tr/kurlar/${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}${pad(d.getUTCMonth() + 1)}${d.getUTCFullYear()}.xml`;
}

function parseXml(xml) {
  const out = {};
  for (const code of ['USD', 'EUR']) {
    const blk = xml.match(new RegExp(`<Currency[^>]*CurrencyCode="${code}"[^>]*>([\\s\\S]*?)</Currency>`));
    const m = blk && blk[1].match(/<ForexBuying>\s*([\d.,]+)\s*<\/ForexBuying>/);
    const v = m ? parseFloat(m[1].replace(',', '.')) : NaN;
    if (!isFinite(v) || v <= 0) return null;
    out[code] = v;
  }
  return out;
}

async function fetchDay(d) {
  const key = ymd(d);
  if (cache.has(key)) return cache.get(key);
  let res;
  try { res = await fetch(urlFor(d), { signal: AbortSignal.timeout(8000) }); }
  catch (e) { throw new Error(t.kur_err_network(e.message)); }
  if (res.status === 404) { cache.set(key, null); return null; }   // yayın yok (tatil)
  if (!res.ok) throw new Error(t.kur_err_http(res.status));
  const rates = parseXml(await res.text());
  const val = rates ? { ...rates, tarih: new Date(key + 'T00:00:00Z') } : null;
  cache.set(key, val);
  return val;
}

/** Tarihe en yakın (öncesi dahil) yayınlanmış kuru döndürür. */
async function getRates(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  for (let i = 0; i <= MAX_GERI; i++) {
    const r = await fetchDay(d);
    if (r) return r;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  throw new Error(t.kur_err_none(ymd(date)));
}

const r2 = n => Math.round(n * 100) / 100;

/**
 * fiyat: { tutar, birim, faturaTarih, ... } ; yedekTarih: edinme tarihi (fatura tarihi yoksa).
 * Dönüş: { fiyat (alanları hesaplanmış), hata (varsa mesaj) }. Hata kaydı engellemez.
 */
async function applyKur(fiyat, yedekTarih) {
  const f = { ...(fiyat && fiyat.toObject ? fiyat.toObject() : fiyat) };
  if (f.tutar == null || !isFinite(f.tutar)) {
    for (const k of ['tutarTL', 'tutarEUR', 'tutarUSD', 'tcmbKurTarih', 'tcmbUSDTL', 'tcmbEURTL']) delete f[k];
    return { fiyat: f };
  }
  const tarih = f.faturaTarih || yedekTarih;
  if (!tarih) return { fiyat: f, hata: t.kur_err_no_date };
  try {
    const k = await getRates(new Date(tarih));
    const birim = f.birim || 'TRY';
    const tl = birim === 'TRY' ? f.tutar : birim === 'USD' ? f.tutar * k.USD : f.tutar * k.EUR;
    f.tutarTL = r2(tl); f.tutarUSD = r2(tl / k.USD); f.tutarEUR = r2(tl / k.EUR);
    f.tcmbKurTarih = k.tarih; f.tcmbUSDTL = k.USD; f.tcmbEURTL = k.EUR;
    return { fiyat: f };
  } catch (e) {
    return { fiyat: f, hata: e.message };
  }
}

module.exports = { getRates, applyKur, parseXml, urlFor };
