'use strict';
/**
 * AFAD form şablonlarını (orijinal sayfa görünümü korunur: üst bilgi, alt bilgi, içerik) doldurup PDF üretir.
 * Şablon sayfası olduğu gibi gömülür; değerler yalnız boş alanların üstüne yazılır.
 * İsteğe bağlı: AKE logosu tüm sayfalarda arkaya silik filigran olarak eklenir.
 */
const fs = require('fs');
const path = require('path');
const { PDFDocument, rgb } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const konum = require('./konum');

const FONT = path.join(__dirname, '..', '..', 'assets', 'fonts', 'LiberationSans-Regular.ttf');
const FONT_KALIN = path.join(__dirname, '..', '..', 'assets', 'fonts', 'LiberationSans-Bold.ttf');
const MUREKKEP = rgb(0.05, 0.1, 0.55);   // doldurulan değerler koyu mavi (basılı metinden ayırt edilir)
const FILIGRAN_OPAKLIK = 0.09;

const bosMu = v => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

/** Metni genişliğe göre kırar */
function satirla(font, metin, boyut, genislik) {
  const satirlar = [];
  for (const par of String(metin).split(/\r?\n/)) {
    let satir = '';
    for (const kelime of par.split(/\s+/).filter(Boolean)) {
      const dene = satir ? satir + ' ' + kelime : kelime;
      if (font.widthOfTextAtSize(dene, boyut) <= genislik || !satir) satir = dene;
      else { satirlar.push(satir); satir = kelime; }
    }
    satirlar.push(satir);
  }
  return satirlar;
}

/**
 * @param {object} p
 *  p.tanim   : { sablon, alanlar:[...] }
 *  p.degerler: { alanId: değer }   (boş/eksik alanlar boş kalır)
 *  p.logo    : Buffer|null (PNG) — silik filigran
 */
async function olustur({ tanim, degerler = {}, logo = null }) {
  const sablonBytes = fs.readFileSync(path.join(konum.KLASOR, tanim.sablon));
  const sablon = await PDFDocument.load(sablonBytes);
  const yer = konum.yerlesim(tanim.sablon);
  const cikti = await PDFDocument.create();
  cikti.registerFontkit(fontkit);
  const font = await cikti.embedFont(fs.readFileSync(FONT), { subset: true });
  const kalin = await cikti.embedFont(fs.readFileSync(FONT_KALIN), { subset: true });
  cikti.setTitle(tanim.baslik || '');
  cikti.setAuthor(''); cikti.setCreator('AKEKOS'); cikti.setProducer('AKEKOS');

  const gomulu = await cikti.embedPages(sablon.getPages());
  const resim = logo ? await cikti.embedPng(logo) : null;
  const sayfalar = [];
  gomulu.forEach((g, i) => {
    const sayfa = cikti.addPage([g.width, g.height]);
    sayfa.drawPage(g);
    if (resim) {   // filigran: çok silik, değerlerin altında kalır (şablonun üstüne, metinlerin altına çizilir)
      const oran = Math.min(g.width * 0.62 / resim.width, g.height * 0.42 / resim.height);
      const w = resim.width * oran, h = resim.height * oran;
      sayfa.drawImage(resim, { x: (g.width - w) / 2, y: (g.height - h) / 2, width: w, height: h, opacity: FILIGRAN_OPAKLIK });
    }
    sayfalar.push({ sayfa, h: g.height });
  });

  const yaz = (sayfaNo, kutu, metin, o = {}) => {
    if (bosMu(metin)) return;
    const { sayfa, h } = sayfalar[sayfaNo || 0];
    const f = o.kalin ? kalin : font;
    const pad = o.pad === undefined ? 2 : o.pad;
    const genislik = Math.max(4, kutu.x1 - kutu.x0 - 2 * pad);
    const yukseklik = kutu.y1 - kutu.y0;
    if (o.beyazla) sayfa.drawRectangle({ x: kutu.x0 + 0.8, y: h - kutu.y1 + 0.8, width: kutu.x1 - kutu.x0 - 1.6, height: yukseklik - 1.6, color: rgb(1, 1, 1) });
    let boyut = o.boyut || 9;
    if (o.cok) {
      let sat = satirla(f, metin, boyut, genislik);
      while (boyut > 5.5 && sat.length * boyut * 1.18 > yukseklik) { boyut -= 0.5; sat = satirla(f, metin, boyut, genislik); }
      const sigan = Math.max(1, Math.floor(yukseklik / (boyut * 1.18)));
      sat.slice(0, sigan).forEach((s, i) => {
        sayfa.drawText(s, { x: kutu.x0 + pad, y: h - kutu.y0 - boyut * 1.0 - i * boyut * 1.18 - 1, size: boyut, font: f, color: MUREKKEP });
      });
      return;
    }
    const tek = String(metin).replace(/\s+/g, ' ');
    while (boyut > 5.5 && f.widthOfTextAtSize(tek, boyut) > genislik) boyut -= 0.5;
    let x = kutu.x0 + pad;
    const gen = f.widthOfTextAtSize(tek, boyut);
    if (o.hiza === 'orta') x = kutu.x0 + (kutu.x1 - kutu.x0 - gen) / 2;
    else if (o.hiza === 'sag') x = kutu.x1 - pad - gen;
    const y = h - (kutu.y0 + kutu.y1) / 2 - boyut * 0.35;
    sayfa.drawText(tek, { x, y, size: boyut, font: f, color: MUREKKEP });
  };

  for (const a of tanim.alanlar) {
    const v = degerler[a.id];
    if (bosMu(v) && a.tur !== 'sec') continue;
    const sayfaNo = a.sayfa || 0;
    if (a.tur === 'isaret') {          // tek onay kutusu
      if (!v) continue;
      isaretle(a.ara, a.n || 0, sayfaNo);
    } else if (a.tur === 'sec') {      // seçenek grubu: değer = seçenek anahtarı (ya da dizi)
      const secili = Array.isArray(v) ? v : (bosMu(v) ? [] : [v]);
      for (const s of secili) {
        const sec = a.secenekler[s];
        if (!sec) continue;
        if (sec.k) isaretKutu({ x0: sec.k[0], y0: sec.k[1], x1: sec.k[2], y1: sec.k[3] }, sayfaNo);
        else isaretle(sec.ara, sec.n || 0, sayfaNo);
      }
    } else if (a.tur === 'parcali') {  // birden çok hücre: değer dizi ya da metinden bölünür
      const parcalar = a.parcala ? a.parcala(v) : (Array.isArray(v) ? v : String(v).split(''));
      a.kutular.forEach((k, i) => yaz(sayfaNo, { x0: k[0], y0: k[1], x1: k[2], y1: k[3] }, parcalar[i], { boyut: a.boyut, hiza: 'orta', beyazla: a.beyazla }));
    } else {
      const kutu = konum.kutuCoz(yer, a);
      yaz(sayfaNo, kutu, v, { boyut: a.boyut, cok: a.tur === 'cok', hiza: a.hiza, beyazla: a.beyazla });
    }
  }
  function isaretle(ara, n, sayfaNo) {
    isaretKutu(konum.onayKutusu(yer, ara, sayfaNo, n), sayfaNo);
  }
  function isaretKutu(k, sayfaNo) {
    const { sayfa, h } = sayfalar[sayfaNo];
    const cx = (k.x0 + k.x1) / 2, cy = h - (k.y0 + k.y1) / 2;
    const r = Math.min(k.x1 - k.x0, k.y1 - k.y0) * 0.38 + 1.2;
    const z = { thickness: 1.5, color: MUREKKEP };
    // kutunun içine çarpı
    sayfa.drawLine({ start: { x: cx - r, y: cy - r + 0.5 }, end: { x: cx + r, y: cy + r + 0.5 }, ...z });
    sayfa.drawLine({ start: { x: cx - r, y: cy + r + 0.5 }, end: { x: cx + r, y: cy - r + 0.5 }, ...z });
  }
  return Buffer.from(await cikti.save());
}

module.exports = { olustur, satirla };
