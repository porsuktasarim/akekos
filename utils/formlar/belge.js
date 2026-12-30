'use strict';
/**
 * Belge motoru: `duzen` tanımından A4 PDF çizer (pdfkit). AFAD formları şablon üzerine yazılmaz, baştan çizilir:
 * sol üstte AFAD logosu, sağ üstte AFAD Akredite rozeti, ortada form adı; isteğe bağlı silik AKE logosu her sayfanın arkasında.
 * Değerler koyu mavi mürekkeple yazılır; boş alanlar elle doldurulabilecek şekilde boş kalır.
 */
const path = require('path');
const PDFDocument = require('pdfkit');
const Y = require('./yardimci');
const ASSET = path.join(__dirname, '..', '..', 'assets');
const FONT = path.join(ASSET, 'fonts'), LOGO = path.join(ASSET, 'logolar');
const M = 36, W = 595.28, H = 841.89, CW = W - 2 * M, ALT = H - 44;
const INK = '#0d1a8c', LINE = '#222222', LABEL = '#333333', BAND = '#e6ebf5';

function deger(e, v) {
  if (v == null || v === '') return '';
  if (e.giris === 'tarih') return Y.gunAyYilMetin(v) || String(v);
  return Array.isArray(v) ? v.join(', ') : String(v);
}

function olustur({ tanim, degerler = {}, logo = null, antet = null, t = require('../../lang/tr') }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', bufferPages: true, margins: { top: M, bottom: 20, left: M, right: M },
      info: { Title: tanim.baslik, Author: '', Creator: 'AKEKOS', Producer: 'AKEKOS' } });
    const parca = []; doc.on('data', c => parca.push(c)); doc.on('end', () => resolve(Buffer.concat(parca))); doc.on('error', reject);
    doc.registerFont('r', path.join(FONT, 'LiberationSans-Regular.ttf')); doc.registerFont('b', path.join(FONT, 'LiberationSans-Bold.ttf'));
    const L = (t.opf && t.opf[tanim.kod]) || { sec: {} };

    const filigran = () => {
      if (!logo) return;
      doc.save(); doc.opacity(0.09);
      try { doc.image(logo, (W - 340) / 2, (H - 340) / 2, { fit: [340, 340], align: 'center', valign: 'center' }); } catch (e) { /* bozuk görsel: filigransız */ }
      doc.restore();
    };
    const ustBilgi = (ilk) => {
      const afad = tanim.afad !== false;
      if (afad) {
        doc.image(path.join(LOGO, 'afad-logo.png'), M, 24, { height: 38 });
        doc.image(path.join(LOGO, 'afad-akredite.png'), W - M - 48, 20, { height: 48 });
        doc.font('b').fontSize(8.5).fillColor('#ffffff');
        doc.roundedRect(W - M - 48 - 8 - 44, 38, 44, 16, 3).fill('#002b6f');
        doc.fillColor('#ffffff').font('b').fontSize(9).text(tanim.ek, W - M - 48 - 8 - 44, 42, { width: 44, align: 'center', lineBreak: false });
        doc.fillColor('#000').font('b').fontSize(ilk ? 15 : 11).text(tanim.baslik, M + 118, ilk ? 36 : 40, { width: CW - 118 - 118 - 12, align: 'center' });
      } else {
        // AFAD ile ilgisi olmayan belge: solda AKE logosu, ortada ekip adı ve belge adı
        if (antet && antet.logo) { try { doc.image(antet.logo, M, 20, { fit: [52, 48] }); } catch (e) { /* bozuk logo */ } }
        if (antet && antet.ad) doc.fillColor('#444').font('b').fontSize(9).text(antet.ad, M + 64, 26, { width: CW - 128, align: 'center', lineBreak: false });
        doc.fillColor('#000').font('b').fontSize(ilk ? 15 : 11).text(tanim.baslik, M + 64, antet && antet.ad ? 40 : 34, { width: CW - 128, align: 'center' });
      }
      doc.moveTo(M, 74).lineTo(W - M, 74).lineWidth(1.2).strokeColor('#002b6f').stroke();
      doc.lineWidth(0.6).strokeColor(LINE);
      doc.x = M; doc.y = 82;
    };
    doc.on('pageAdded', filigran);
    filigran(); ustBilgi(true);
    let ilkSayfa = true;
    const yeniSayfa = () => { doc.addPage(); ustBilgi(false); ilkSayfa = false; };
    const sigdir = (yuk) => { if (doc.y + yuk > ALT) yeniSayfa(); };

    if (tanim.giris) { doc.font('r').fontSize(8.5).fillColor(LABEL).text(tanim.giris, M, doc.y, { width: CW, align: 'justify' }); doc.moveDown(0.6); }

    // seçenek satırlarını kaydır: [{x, y, e}] ; yükseklik hesabı için ayrı çalışır
    const secenekAd = (e, k) => (e.t === 'secim' ? k : ((L.sec && L.sec[e.id] && L.sec[e.id][k]) || (typeof e.secenekler[k] === 'string' ? e.secenekler[k] : k)));
    const secenekListe = (e) => (e.t === 'secim' ? e.secenekler : Object.keys(e.secenekler));
    function secenekYerlesim(e, w) {
      doc.font('r').fontSize(9);
      const pos = []; let cx = 4, cy = 0;
      for (const k of secenekListe(e)) {
        const ad = secenekAd(e, k), gen = 11 + doc.widthOfString(ad) + 12;
        if (cx + gen > w - 4 && cx > 4) { cx = 4; cy += 13; }
        pos.push({ k, ad, x: cx, y: cy }); cx += gen;
      }
      return { pos, yuk: cy + 13 };
    }
    function etiketYuk(e, w) { doc.font('r').fontSize(7.5); return doc.heightOfString(e.etiket || '', { width: w - 8 }); }
    function hucreYuk(e, w) {
      const ey = etiketYuk(e, w);
      if (e.t === 'sec' || e.t === 'secim') return 4 + ey + 3 + secenekYerlesim(e, w).yuk + 4;
      const v = deger(e, degerler[e.id]); doc.font('r').fontSize(10);
      const vy = v ? doc.heightOfString(v, { width: w - 8 }) : 0;
      return Math.max(e.h || 30, 4 + ey + 3 + vy + 4);
    }
    function hucreCiz(e, x, y, w, hh) {
      doc.rect(x, y, w, hh).lineWidth(0.6).strokeColor(LINE).stroke();
      doc.font('r').fontSize(7.5).fillColor(LABEL).text(e.etiket || '', x + 4, y + 3.5, { width: w - 8 });
      const ty = y + 4 + etiketYuk(e, w) + 3;
      const v = degerler[e.id];
      if (e.t === 'sec' || e.t === 'secim') {
        const { pos } = secenekYerlesim(e, w);
        const secili = e.t === 'secim' ? [v] : [].concat(v || []);
        for (const o of pos) {
          const bx = x + o.x, by = y + (ty - y) + o.y;
          doc.rect(bx, by + 1, 8, 8).lineWidth(0.6).strokeColor(LINE).stroke();
          if (secili.map(String).includes(String(o.k))) { doc.save().lineWidth(1.4).lineJoin('round').lineCap('round').strokeColor(INK).moveTo(bx + 1.5, by + 5.5).lineTo(bx + 3.6, by + 8).lineTo(bx + 8.5, by + 0.5).stroke().restore(); }
          doc.font('r').fontSize(9).fillColor('#000').text(o.ad, bx + 11, by, { lineBreak: false });
        }
      } else {
        const s = deger(e, v);
        if (s) doc.font('r').fontSize(10).fillColor(INK).text(s, x + 4, ty, { width: w - 8 });
      }
      doc.fillColor('#000');
    }

    for (const e of tanim.duzen) {
      if (e.t === 'baslik') {
        sigdir(40); const y = doc.y + 2;
        doc.rect(M, y, CW, 17).fill(BAND); doc.fillColor('#002b6f').font('b').fontSize(10).text(e.metin, M + 5, y + 4, { width: CW - 10, lineBreak: false }); doc.fillColor('#000');
        doc.x = M; doc.y = y + 21;
      } else if (e.t === 'metin') {
        sigdir(30); if (e.buyuk) { doc.font('b').fontSize(14).fillColor('#000').text(e.metin, M + 6, doc.y, { width: CW - 12, align: 'left' }); doc.moveDown(0.9); } else { doc.font('r').fontSize(8).fillColor(LABEL).text(e.metin, M, doc.y, { width: CW, align: 'justify' }); doc.fillColor('#000'); doc.moveDown(0.5); }
      } else if (e.t === 'satir' || e.t === 'alan' || e.t === 'sec' || e.t === 'secim') {
        const hucreler = e.t === 'satir' ? e.hucreler : [{ ...e, g: 1 }];
        const top = hucreler.reduce((a, c) => a + (c.g || 1), 0);
        const gen = hucreler.map(c => ((c.g || 1) / top) * CW);
        const hh = Math.max(...hucreler.map((c, i) => hucreYuk(c, gen[i])));
        sigdir(hh);
        let x = M; const y = doc.y;
        hucreler.forEach((c, i) => { hucreCiz(c, x, y, gen[i], hh); x += gen[i]; });
        doc.x = M; doc.y = y + hh;
      } else if (e.t === 'notlar') {
        yeniSayfa();
        doc.font('b').fontSize(12).fillColor('#002b6f').text(e.baslik, M, doc.y, { width: CW }); doc.moveDown(0.5).fillColor('#000');
        for (const [kod, metin] of e.maddeler) {
          doc.font('r').fontSize(9);
          const hy = doc.heightOfString(metin, { width: CW - 40 });
          sigdir(hy + 6);
          const y = doc.y; doc.font('b').fontSize(9).text(kod, M, y, { width: 36, lineBreak: false });
          doc.font('r').fontSize(9).text(metin, M + 40, y, { width: CW - 40, align: 'justify' }); doc.moveDown(0.35);
        }
      }
    }
    // alt bilgi: belge adı ve sayfa numarası
    const n = doc.bufferedPageRange().count;
    for (let i = 0; i < n; i++) {
      doc.switchToPage(i); doc.page.margins.bottom = 0;
      doc.font('r').fontSize(7.5).fillColor('#666').text(`${tanim.ek} · ${tanim.baslik}`, M, H - 30, { width: CW / 2, lineBreak: false });
      doc.text(`${i + 1}/${n}`, M + CW / 2, H - 30, { width: CW / 2, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}
module.exports = { olustur };
