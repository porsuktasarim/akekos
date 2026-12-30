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
    satirlar: satirlar.map((s, i) => [s.grup || '', String(i + 1), s.ad, s.baslatan ? t.arama_starter_pdf : (s.arayan || ''), s.telefon, bos ? '' : (t.op_call_result[s.sonuc] || ''), bos ? '' : s.not]),
    bosSatir: 3,
  });
}

/**
 * Arama ağacı (SmartArt "hiyerarşi" görünümü, soldan sağa). Düğümler arama sırasına göre gelir.
 * dugumler: [{id, ust, ad, grup, baslatan, sonuc, not, donus}] ; ust: arayanın id'si ('' = aramayı başlatan arar)
 * Renk: ulaşıldı (geliyor) yeşil, ulaşılamadı kırmızı (notuyla), gelemez amber. Başlangıç saati kökte, her grubun lideri için dönüş saati kutunun altında.
 */
function aramaAgaci({ t, ekipAdi, opAd, dugumler, ilk, son, bos, logo, antet }) {
  return new Promise((resolve, reject) => {
    const PW = H, PH = W, MG = 30; // yatay A4
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', bufferPages: true, margins: { top: MG, bottom: MG, left: MG, right: MG }, info: { Title: t.op_pdf_call_title, Creator: 'AKEKOS', Producer: 'AKEKOS' } });
    const parcalar = []; doc.on('data', c => parcalar.push(c)); doc.on('end', () => resolve(Buffer.concat(parcalar))); doc.on('error', reject);
    doc.registerFont('r', path.join(FONT, 'LiberationSans-Regular.ttf')); doc.registerFont('b', path.join(FONT, 'LiberationSans-Bold.ttf'));
    const zaman = d => (!bos && d ? `${Y.gunAyYilMetin(d)} ${saat(d)}` : '……:……');
    const sdk = d => (!bos && d ? saat(d) : '……:……');

    // ağaç kur
    const baslatan = dugumler.find(d => d.baslatan);
    const kayit = new Map(dugumler.map(d => [String(d.id), { ...d, cocuk: [] }]));
    const kokler = [];
    for (const d of kayit.values()) {
      let u = d.ust && kayit.has(String(d.ust)) ? String(d.ust) : '';
      if (!u && baslatan && String(baslatan.id) !== String(d.id)) u = String(baslatan.id);
      if (u && u !== String(d.id)) kayit.get(u).cocuk.push(d); else kokler.push(d);
    }
    // döngü/yetim güvenliği: ulaşılmayanları köke ekle
    const gor = new Set(); const say = n => { if (gor.has(n.id)) return; gor.add(n.id); n.cocuk.forEach(say); };
    kokler.forEach(say); for (const d of kayit.values()) if (!gor.has(d.id)) { kokler.push(d); say(d); }
    const kok = kokler.length === 1 && kokler[0].baslatan ? kokler[0] : { id: '_kok', ad: t.arama_starter_pdf, cocuk: kokler, sanal: true, baslatan: true };
    let sira = 0; const sirala = n => { if (!n.sanal) n.no = ++sira; n.cocuk.forEach(sirala); }; sirala(kok);
    const dd = []; (function gez(n, d) { n.d = d; dd.push(n); n.cocuk.forEach(c => gez(c, d + 1)); })(kok, 0);
    const maxD = Math.max(...dd.map(n => n.d)); let yaprak = 0;
    (function yer(n) { if (!n.cocuk.length) { n.row = yaprak++; return; } n.cocuk.forEach(yer); n.row = (n.cocuk[0].row + n.cocuk[n.cocuk.length - 1].row) / 2; })(kok);

    const ustY = MG + 62, altY = PH - MG - 18;
    const rowH = Math.max(34, Math.min(54, (altY - ustY) / Math.max(yaprak, 1)));
    const sayfaSatir = Math.max(1, Math.floor((altY - ustY) / rowH));
    const gap = 26, boxW = Math.min(190, (PW - 2 * MG - gap * maxD) / (maxD + 1)), boxH = rowH - 8;

    const filigran = () => { if (!logo) return; doc.save(); doc.opacity(0.07); try { doc.image(logo, (PW - 300) / 2, (PH - 300) / 2, { fit: [300, 300] }); } catch (e) { /* bozuk görsel */ } doc.restore(); };
    const baslikCiz = () => {
      filigran();
      if (antet && antet.logo) { try { doc.image(antet.logo, MG, MG - 4, { fit: [40, 40] }); } catch (e) { /* bozuk logo */ } }
      if (antet && antet.ad) doc.font('b').fontSize(9).fillColor('#444').text(antet.ad, MG + 46, MG, { width: PW - 2 * MG - 92, align: 'center', lineBreak: false });
      doc.font('b').fontSize(14).fillColor('#000').text(t.op_pdf_call_title, MG + 46, MG + 12, { width: PW - 2 * MG - 92, align: 'center', lineBreak: false });
      doc.font('r').fontSize(8.5).fillColor('#333').text(`${ekipAdi} — ${opAd}`, MG + 46, MG + 30, { width: PW - 2 * MG - 92, align: 'center', lineBreak: false });
      // gösterge
      let x = PW - MG - 250; const y = MG + 44;
      [['#c8e6c9', '#2e7d32', t.arama_legend_ok], ['#ffcdd2', '#c62828', t.arama_legend_no], ['#ffe9b3', '#b26a00', t.arama_legend_cant]].forEach(([f, s, e]) => { doc.rect(x, y, 9, 9).fillAndStroke(f, s); doc.font('r').fontSize(7.5).fillColor('#000').text(e, x + 12, y + 1, { lineBreak: false }); x += 84; });
    };
    baslikCiz(); doc.on('pageAdded', baslikCiz);
    const konum = n => { const p = Math.floor(n.row / sayfaSatir); return { p, x: MG + n.d * (boxW + gap), y: ustY + (n.row - p * sayfaSatir) * rowH }; };
    const stil = n => (bos ? ['#ffffff', '#555'] : n.sonuc === 'geliyor' ? ['#c8e6c9', '#2e7d32'] : n.sonuc === 'ulasilamadi' ? ['#ffcdd2', '#c62828'] : n.sonuc === 'gelemez' ? ['#ffe9b3', '#b26a00'] : ['#ffffff', '#555']);

    const sayfaSayisi = Math.floor((Math.max(yaprak, 1) - 1) / sayfaSatir) + 1;
    for (let i = 1; i < sayfaSayisi; i++) doc.addPage();
    // bağlantı çizgileri
    for (const n of dd) {
      if (!n.cocuk.length) continue;
      const a = konum(n);
      for (const c of n.cocuk) {
        const b = konum(c); if (a.p !== b.p) continue;
        doc.switchToPage(a.p);
        const x1 = a.x + boxW, y1 = a.y + boxH / 2, x2 = b.x, y2 = b.y + boxH / 2, xm = x1 + gap / 2;
        doc.lineWidth(1).strokeColor('#777').moveTo(x1, y1).lineTo(xm, y1).lineTo(xm, y2).lineTo(x2, y2).stroke();
      }
    }
    for (const n of dd) {
      const { p, x, y } = konum(n); doc.switchToPage(p);
      const [f, s] = stil(n);
      doc.roundedRect(x, y, boxW, boxH, 4).lineWidth(n.sanal ? 1.4 : 1).fillAndStroke(f, s);
      const ek = n.sanal ? 0 : 16;
      if (!n.sanal) { doc.circle(x + 9, y + 9, 6.5).fill(s); doc.font('b').fontSize(7).fillColor('#fff').text(String(n.no), x + 2.5, y + 6.2, { width: 13, align: 'center', lineBreak: false }); }
      doc.font('b').fontSize(9).fillColor('#000').text(n.ad, x + 3 + ek, y + 4, { width: boxW - 6 - ek, lineBreak: false, ellipsis: true });
      let ty = y + 15;
      const alt = n.grup || (n.baslatan && !n.sanal ? t.arama_starter_pdf : '');
      if (alt) { doc.font('r').fontSize(7).fillColor('#444').text(alt, x + 3 + ek, ty, { width: boxW - 6 - ek, lineBreak: false, ellipsis: true }); ty += 8.5; }
      if (!bos && n.not) { doc.font('r').fontSize(7.5).fillColor(n.sonuc === 'ulasilamadi' ? '#b71c1c' : '#222').text(n.not, x + 4, ty, { width: boxW - 8, height: Math.max(8, y + boxH - ty - 1), ellipsis: true }); }
      if (n.cocuk.length) {
        const e = n.d === 0 ? [`${t.arama_start_time}: ${zaman(ilk)}`, `${t.arama_end_time}: ${zaman(son)}`] : [`${t.arama_return_time}: ${sdk(n.donus)}`];
        doc.font('b').fontSize(7.5).fillColor('#1a4d8f');
        e.forEach((m, i) => doc.text(m, x, y + boxH + 1 + i * 8, { width: boxW, align: 'center', lineBreak: false }));
      }
    }
    const nsay = doc.bufferedPageRange().count;
    for (let i = 0; i < nsay; i++) { doc.switchToPage(i); doc.page.margins.bottom = 0; doc.font('r').fontSize(8).fillColor('#666').text(`${i + 1}/${nsay}`, MG, PH - 22, { width: PW - 2 * MG, align: 'right', lineBreak: false }); }
    doc.end();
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
module.exports = { aramaAgaci, manifestoPdf, aramaListesi, katilimListesi, ceridePdf, SONUC_AD };
