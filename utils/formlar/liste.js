'use strict';
/**
 * AKEKOS'un kendi liste çıktıları (AFAD formu değildir; ekibin kendi formu): Arama (çağrı) listesi ve Toplanma katılım/imza listesi.
 * A4 dikey; isteğe bağlı silik AKE logosu her sayfanın arkasına çizilir.
 */
const path = require('path');
const PDFDocument = require('pdfkit');
const Y = require('./yardimci');
const FONT = path.join(__dirname, '..', '..', 'assets', 'fonts');
const M = 40, W = 595.28, H = 841.89;

const iki = n => String(n).padStart(2, '0');
const saat = d => (d ? `${iki(new Date(d).getHours())}:${iki(new Date(d).getMinutes())}` : '');

/**
 * @param {object} o  { baslik, ustMetin, altMetin, sutunlar:[{ad, g}], satirlar:[[...]], bosSatir, satirY, logo, imzaYok }
 * @returns Promise<Buffer>
 */
function tablo(o) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', bufferPages: true, margins: { top: M, bottom: M, left: M, right: M }, info: { Title: o.baslik, Author: '', Creator: 'AKEKOS', Producer: 'AKEKOS' } });
    const parcalar = []; doc.on('data', c => parcalar.push(c)); doc.on('end', () => resolve(Buffer.concat(parcalar))); doc.on('error', reject);
    doc.registerFont('r', path.join(FONT, 'LiberationSans-Regular.ttf')); doc.registerFont('b', path.join(FONT, 'LiberationSans-Bold.ttf'));
    const filigran = () => {
      if (!o.logo) return;
      doc.save(); doc.opacity(0.09);
      try { doc.image(o.logo, (W - 330) / 2, (H - 330) / 2, { fit: [330, 330], align: 'center', valign: 'center' }); } catch (e) { /* bozuk görsel: filigransız */ }
      doc.restore();
    };
    let ilk = true;
    doc.on('pageAdded', () => { filigran(); });
    filigran();

    const genislikToplam = W - 2 * M;
    const topG = o.sutunlar.reduce((a, c) => a + c.g, 0);
    const g = o.sutunlar.map(c => (c.g / topG) * genislikToplam);
    const satirY = o.satirY || 26;

    const baslikCiz = () => {
      const a = o.antet;
      if (a && a.logo) { try { doc.image(a.logo, M, M - 6, { fit: [44, 44] }); } catch (e) { /* bozuk logo */ } }
      if (a && a.ad) { doc.font('b').fontSize(9).fillColor('#444').text(a.ad, M + 50, M, { width: genislikToplam - 100, align: 'center' }); }
      doc.font('b').fontSize(13).fillColor('#000').text(o.baslik, a ? M + 50 : M, a && a.ad ? M + 14 : M, { width: a ? genislikToplam - 100 : genislikToplam, align: 'center' });
      if (ilk) {
        doc.moveDown(0.4).font('r').fontSize(9.5).text(o.ustMetin || '', { width: genislikToplam, align: 'justify' });
        doc.moveDown(0.8);
      } else doc.moveDown(0.6);
      let x = M; const y = doc.y;
      doc.font('b').fontSize(9);
      o.sutunlar.forEach((c, i) => { doc.rect(x, y, g[i], 22).fillAndStroke('#e8e8e8', '#000'); doc.fillColor('#000').text(c.ad, x + 3, y + 7, { width: g[i] - 6, align: 'center', lineBreak: false }); x += g[i]; });
      doc.y = y + 22; doc.x = M; ilk = false;
    };
    baslikCiz();
    const tum = o.satirlar.concat(Array.from({ length: o.bosSatir || 0 }, (_, i) => [String(o.satirlar.length + i + 1)]));
    for (const sat of tum) {
      if (doc.y + satirY > H - M - 30) { doc.addPage(); baslikCiz(); }
      let x = M; const y = doc.y;
      sat.length < o.sutunlar.length && (sat.length = o.sutunlar.length);
      o.sutunlar.forEach((c, i) => {
        doc.rect(x, y, g[i], satirY).stroke('#000');
        const v = sat[i] == null ? '' : String(sat[i]);
        if (v) { doc.font('r').fontSize(c.boyut || 9.5).fillColor('#000').text(v, x + 3, y + (satirY - 11) / 2, { width: g[i] - 6, align: c.hiza || 'left', lineBreak: false, ellipsis: true }); }
        x += g[i];
      });
      doc.y = y + satirY; doc.x = M;
    }
    if (o.altMetin) { doc.moveDown(1).font('r').fontSize(9).fillColor('#000').text(o.altMetin, M, doc.y, { width: genislikToplam }); }
    const n = doc.bufferedPageRange().count;
    for (let i = 0; i < n; i++) {
      doc.switchToPage(i); doc.page.margins.bottom = 0;
      doc.font('r').fontSize(8).fillColor('#666').text(`${i + 1}/${n}`, M, H - 28, { width: W - 2 * M, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}

const SONUC_AD = { geliyor: 'Ulaşıldı - geliyor', ulasilamadi: 'Ulaşılamadı', gelemez: 'Gelemeyecek' };

/** Arama (çağrı) listesi. satirlar: [{ad, telefon, aramaZamani, sonuc, not}] ; bos=true → kayıtlı arama bilgileri yazılmaz */
function aramaListesi({ t, ekipAdi, opAd, satirlar, bos, logo, antet, ilk, son }) {
  const zaman = (d) => (!bos && d ? `${Y.gunAyYilMetin(d)} ${saat(d)}` : '…… / …… / ………. ……:……');
  return tablo({ antet,
    baslik: t.op_pdf_call_title, ustMetin: `${t.op_pdf_call_intro(ekipAdi, opAd)}\n${t.op_pdf_call_first}: ${zaman(ilk)}     ${t.op_pdf_call_last}: ${zaman(son)}`, logo,
    sutunlar: [{ ad: t.arama_col_group, g: 9 }, { ad: '#', g: 4, hiza: 'center' }, { ad: t.op_pdf_col_name, g: 21 }, { ad: t.op_pdf_col_caller, g: 15 }, { ad: t.op_pdf_col_phone, g: 12 }, { ad: t.op_pdf_col_result, g: 17 }, { ad: t.op_pdf_col_note, g: 22 }],
    satirlar: satirlar.map((s, i) => [s.grup || '', String(i + 1), (s.baslatan ? '★ ' : '') + s.ad, s.baslatan ? t.arama_starter_pdf : (s.arayan || ''), s.telefon, bos ? '' : (t.op_call_result[s.sonuc] || ''), bos ? '' : s.not]),
    bosSatir: 3,
  });
}

/** Toplanma çağrısı katılım (imza) listesi. Saat doluysa yazılır, imza her zaman ıslak imza için boş kalır */
function katilimListesi({ t, ekipAdi, tarih, satirlar, bos, logo, antet }) {
  const tarihMetin = tarih ? `${Y.gunAyYilMetin(tarih)} tarihinde saat ${saat(tarih)} itibarıyla` : '…… / …… / …………. tarihinde saat ……:…… itibarıyla';
  return tablo({ antet,
    baslik: t.op_pdf_att_title, ustMetin: t.op_pdf_att_intro(ekipAdi, tarihMetin), logo, satirY: 28,
    sutunlar: [{ ad: '#', g: 5, hiza: 'center' }, { ad: t.op_pdf_col_name_caps, g: 38 }, { ad: t.op_pdf_col_time, g: 12, hiza: 'center' }, { ad: t.op_pdf_col_sign, g: 45 }],
    satirlar: satirlar.map((s, i) => [String(i + 1), s.ad, bos ? '' : saat(s.geldiZamani), '']),
    bosSatir: 5,
  });
}
/** Görev ceridesi: adım, başlangıç, bitiş. Elle eklenen satırlar sona gelir, boş satırlar elle doldurmaya yer bırakır */
function ceridePdf({ t, ekipAdi, opAd, satirlar, logo, antet }) {
  return tablo({ antet,
    baslik: t.op_pdf_log_title, ustMetin: t.op_pdf_log_intro(ekipAdi, opAd), logo, satirY: 24,
    sutunlar: [{ ad: '#', g: 5, hiza: 'center' }, { ad: t.op_ceride_step, g: 45 }, { ad: t.op_ceride_start, g: 25, hiza: 'center' }, { ad: t.op_ceride_end, g: 25, hiza: 'center' }],
    satirlar, bosSatir: 6,
  });
}
/** Personel / telsiz manifestosu (kadrodan). satirlar: [{ad, rol, kan, telefon, telsiz}] ; tur: personel | telsiz */
function manifestoPdf({ t, tur, ekipAdi, opAd, satirlar, logo, antet }) {
  const telsiz = tur === 'telsiz';
  return tablo({
    antet, logo, satirY: 24, baslik: telsiz ? t.op_pdf_radio_title : t.op_pdf_man_title, ustMetin: t.op_pdf_man_intro(ekipAdi, opAd),
    sutunlar: telsiz
      ? [{ ad: '#', g: 5, hiza: 'center' }, { ad: t.op_pdf_col_name, g: 28 }, { ad: t.op_crew_role, g: 18 }, { ad: t.op_crew_radio, g: 16 }, { ad: t.op_pdf_col_device, g: 18 }, { ad: t.op_pdf_col_channel, g: 15 }]
      : [{ ad: '#', g: 5, hiza: 'center' }, { ad: t.op_pdf_col_name, g: 30 }, { ad: t.op_crew_role, g: 20 }, { ad: t.op_pdf_col_blood, g: 10, hiza: 'center' }, { ad: t.op_pdf_col_phone, g: 18 }, { ad: t.op_crew_radio, g: 17 }],
    satirlar: satirlar.map((s, i) => telsiz ? [String(i + 1), s.ad, s.rol, s.telsiz, '', ''] : [String(i + 1), s.ad, s.rol, s.kan, s.telefon, s.telsiz]),
    bosSatir: 4,
  });
}
module.exports = { manifestoPdf, aramaListesi, katilimListesi, ceridePdf, SONUC_AD };
