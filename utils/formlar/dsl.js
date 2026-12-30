'use strict';
/**
 * Belge tanımı kurucuları. Bir form `duzen` dizisiyle tanımlanır; hem PDF çizimi (belge.js) hem düzenleme ekranı
 * (alanlar) aynı tanımdan türetilir. Birim: pt, A4.
 *  m(id, etiket, g, o)        metin/tarih/saat/sayı/çok satırlı alan hücresi (o.giris, o.h)
 *  sec(id, etiket, {k:Ad}, o) işaret kutulu seçenekler (o.coklu: birden çok seçim)
 *  secim(id, etiket, [..], o) değeri metin olan seçenekler (ör. Evet/Hayır)
 *  satir(...hucreler)         yan yana hücreler; hücre genişliği ağırlığına (g) göre bölünür
 *  h(metin) bölüm başlığı · p(metin) açıklama paragrafı · notlar(baslik, [[kod, metin]]) yönlendirme sayfası
 */
const m = (id, etiket, g = 1, o = {}) => ({ t: 'alan', id, etiket, g, giris: 'metin', ...o });
const sec = (id, etiket, secenekler, o = {}) => ({ t: 'sec', id, etiket, g: 1, giris: 'sec', tur: 'sec', secenekler, ...o });
const secim = (id, etiket, secenekler, o = {}) => ({ t: 'secim', id, etiket, g: 1, giris: 'secim', secenekler, ...o });
const satir = (...hucreler) => ({ t: 'satir', hucreler });
const h = metin => ({ t: 'baslik', metin });
const p = (metin, o = {}) => ({ t: 'metin', metin, ...o });
const notlar = (baslik, maddeler) => ({ t: 'notlar', baslik, maddeler });
/** düzenden düzenleme alanları: sıra düzendeki sıradır */
function alanlar(duzen) {
  const out = [];
  for (const e of duzen) {
    if (e.t === 'satir') e.hucreler.forEach(c => out.push(c));
    else if (e.t === 'alan' || e.t === 'sec' || e.t === 'secim') out.push(e);
  }
  return out.map(a => { const { t, g, h: yuk, ...x } = a; return { ...x, tur: x.tur || (x.giris === 'cok' ? 'cok' : undefined) }; });
}
module.exports = { m, sec, secim, satir, h, p, notlar, alanlar };

/** Form tanımını tamamlar: düzenleme alanları düzenden türetilir */
const bitir = (t) => ({ ...t, alanlar: alanlar(t.duzen) });
module.exports.bitir = bitir;
