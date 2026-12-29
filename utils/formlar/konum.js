'use strict';
/**
 * AFAD form şablonlarındaki yerleşim (tools/formlar/kutu_cikar.py ile çıkarılan .layout.json) üzerinde konum bulma.
 * Koordinatlar PDF noktasıdır; başlangıç sol-üst köşedir (y aşağı artar).
 */
const fs = require('fs');
const path = require('path');

const KLASOR = path.join(__dirname, '..', '..', 'assets', 'formlar');
const onbellek = new Map();

function yerlesim(dosya) {
  if (!onbellek.has(dosya)) {
    onbellek.set(dosya, JSON.parse(fs.readFileSync(path.join(KLASOR, dosya.replace(/\.pdf$/, '.layout.json')), 'utf8')));
  }
  return onbellek.get(dosya);
}

const norm = s => String(s || '').toLocaleLowerCase('tr-TR');

/** Bir ifadeyi (boşlukla ayrılmış kelimeler) sayfada bulur; birleşik sınır kutusu döner. n: kaçıncı eşleşme (0'dan). */
function ifadeBul(sayfa, ifade, n = 0) {
  const parcalar = String(ifade).trim().split(/\s+/).map(norm);
  const k = sayfa.kelimeler;
  let say = 0;
  for (let i = 0; i + parcalar.length <= k.length; i++) {
    let tamam = true;
    for (let j = 0; j < parcalar.length; j++) if (norm(k[i + j].t) !== parcalar[j]) { tamam = false; break; }
    if (!tamam) continue;
    if (say++ < n) continue;
    const son = k[i + parcalar.length - 1];
    const ilk = k[i];
    return { x0: ilk.x0, y0: Math.min(ilk.y0, son.y0), x1: son.x1, y1: Math.max(ilk.y1, son.y1), sonraki: k[i + parcalar.length] || null, sira: i, uzunluk: parcalar.length };
  }
  return null;
}

/** Noktayı içeren en küçük hücre */
function hucre(sayfa, x, y) {
  let en = null, alan = Infinity;
  for (const c of sayfa.hucreler) {
    if (x >= c.x0 - 0.5 && x <= c.x1 + 0.5 && y >= c.y0 - 0.5 && y <= c.y1 + 0.5) {
      const a = (c.x1 - c.x0) * (c.y1 - c.y0);
      if (a < alan) { alan = a; en = c; }
    }
  }
  return en;
}

/**
 * Alan tanımından kutu(lar) çözer. Dönen: { x0,y0,x1,y1 } (sol-üst başlangıçlı).
 *  k: [x0,y0,x1,y1] doğrudan · sonra: 'etiket' (aynı satırda, etiketten sonra; sinir: sonraki etiket)
 *  altinda: 'etiket' (etiketi içeren hücrede, etiketin altı)
 */
function kutuCoz(yer, alan) {
  const sayfa = yer.sayfalar[alan.sayfa || 0];
  if (alan.k) return { x0: alan.k[0], y0: alan.k[1], x1: alan.k[2], y1: alan.k[3] };
  if (alan.sonra) {
    const e = ifadeBul(sayfa, alan.sonra, alan.n || 0);
    if (!e) throw new Error('Etiket bulunamadı: ' + alan.sonra);
    let x1 = (alan.sagSinir || sayfa.w - 40);
    if (alan.sinir) {
      const s = ifadeBul(sayfa, alan.sinir, alan.sinirN || 0);
      if (s) x1 = s.x0 - 4;
    } else {
      // aynı hücre sınırını aşma
      const h = hucre(sayfa, e.x1 - 1, (e.y0 + e.y1) / 2);
      if (h) x1 = Math.min(x1, h.x1 - 2);
    }
    return { x0: e.x1 + 4, y0: e.y0 - 1, x1, y1: e.y1 + 1 };
  }
  if (alan.altinda) {
    const e = ifadeBul(sayfa, alan.altinda, alan.n || 0);
    if (!e) throw new Error('Etiket bulunamadı: ' + alan.altinda);
    const h = hucre(sayfa, (e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2);
    if (!h) throw new Error('Hücre bulunamadı: ' + alan.altinda);
    return { x0: h.x0 + 2, y0: Math.min(e.y1 + 1, h.y1 - 8), x1: h.x1 - 2, y1: h.y1 - 1 };
  }
  throw new Error('Alan konumu yok: ' + (alan.id || ''));
}

/** Onay kutusu (☐) konumu: etiketten sonraki ilk kutu simgesi */
function onayKutusu(yer, ara, sayfaNo = 0, n = 0) {
  const sayfa = yer.sayfalar[sayfaNo];
  const e = ifadeBul(sayfa, ara, n);
  if (!e) throw new Error('Etiket bulunamadı: ' + ara);
  for (let i = e.sira + e.uzunluk; i < Math.min(sayfa.kelimeler.length, e.sira + e.uzunluk + 3); i++) {
    const w = sayfa.kelimeler[i];
    if (w.t === '☐') return { x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 };
  }
  throw new Error('Onay kutusu bulunamadı: ' + ara);
}

module.exports = { yerlesim, ifadeBul, hucre, kutuCoz, onayKutusu, KLASOR };
