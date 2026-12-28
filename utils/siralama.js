'use strict';
/**
 * Liste sıralaması (sütun başlığına tıklayarak).
 *  • Sayfalamalı listeler (kişiler, sarf/aksesuar, ekipman) SUNUCUDA sıralanır: ?sirala=<alan>&yon=asc|desc.
 *    Tüm kayıtlar üzerinden Türkçe harf sırasıyla (ı/İ, ş, ğ…) ve doğal sayı sırasıyla (2 < 10) sıralanır; boş değerler hep sonda kalır.
 *    Sıralama istenmediyse rotalar eski (veritabanı) sırasıyla çalışır; bu yardımcı yalnız istenince kullanılır.
 *  • Sayfalamasız tablolar tarayıcıda (views/partials/siralama.ejs) sıralanır.
 */
const COL = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });
const bos = v => v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v));

/** İstekten sıralamayı okur; geçersiz/yoksa null. izinli: alan adı listesi ya da nesne anahtarları */
function oku(query, izinli) {
  const liste = Array.isArray(izinli) ? izinli : Object.keys(izinli);
  const alan = query && typeof query.sirala === 'string' ? query.sirala : '';
  if (!liste.includes(alan)) return null;
  return { alan, yon: query.yon === 'desc' ? 'desc' : 'asc' };
}

/** Kararlı sıralama: eşit değerler girişteki (varsayılan) sırasını korur; boşlar her iki yönde de sonda */
function sirala(satirlar, anahtar, yon) {
  const k = yon === 'desc' ? -1 : 1;
  return satirlar.map((x, i) => ({ x, i, v: anahtar(x) })).sort((a, b) => {
    const ab = bos(a.v), bb = bos(b.v);
    if (ab || bb) return ab === bb ? a.i - b.i : (ab ? 1 : -1);
    const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : COL.compare(String(a.v), String(b.v));
    return c ? c * k : a.i - b.i;
  }).map(o => o.x);
}

/** Hafif kayıtları sıralar, istenen sayfanın kimliklerini verir. Ardından rota o kimlikleri tam kayıtlarla yükleyip sıraya dizer. */
function sayfaIdleri(hafif, anahtar, s, sayfa, limit) {
  const sirali = sirala(hafif, anahtar, s.yon);
  return { toplam: sirali.length, idler: sirali.slice((sayfa - 1) * limit, sayfa * limit).map(x => x._id) };
}
/** Tam kayıtları kimlik sırasına dizer */
function idSirasinaDiz(kayitlar, idler) {
  const sira = new Map(idler.map((id, i) => [String(id), i]));
  return kayitlar.slice().sort((a, b) => sira.get(String(a._id)) - sira.get(String(b._id)));
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Sütun başlığı (<th>): tıklanınca aynı sayfayı sıralayarak açar; mevcut süzgeçleri korur, sayfayı başa alır */
function baslik(req, s, alan, etiket, sinif) {
  const q = new URLSearchParams();
  Object.entries(req.query || {}).forEach(([k, v]) => { if (k === 'sirala' || k === 'yon' || k === 'sayfa') return; [].concat(v).forEach(x => q.append(k, x)); });
  const aktif = s && s.alan === alan;
  q.set('sirala', alan); q.set('yon', aktif && s.yon === 'asc' ? 'desc' : 'asc');
  const yol = String(req.originalUrl || '').split('?')[0];
  const ikon = aktif ? (s.yon === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort';
  return `<th class="sira-th ${sinif || ''}" aria-sort="${aktif ? (s.yon === 'asc' ? 'ascending' : 'descending') : 'none'}"><a href="${esc(yol + '?' + q.toString())}" class="text-reset text-decoration-none">${esc(etiket)} <i class="fas ${ikon} sira-ikon"></i></a></th>`;
}
/** Görünüme sıralama durumunu verir: siralama (başlık okları için) ve siraEk (sayfalama bağlantılarına eklenecek parametreler) */
function goruntuye(res, s) {
  res.locals.siralama = s;
  res.locals.siraEk = s ? { sirala: s.alan, yon: s.yon } : {};
}

module.exports = { oku, sirala, sayfaIdleri, idSirasinaDiz, baslik, goruntuye, COL };
