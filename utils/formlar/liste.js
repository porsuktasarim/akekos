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
    satirlar: satirlar.map((s, i) => [s.grup || '', String(i + 1), s.ad + (s.gorev ? ' (' + s.gorev + ')' : ''), s.baslatan ? t.arama_starter_pdf : (s.arayan || ''), s.telefon, bos ? '' : (t.op_call_result[s.sonuc] || ''), bos ? '' : s.not]),
    bosSatir: 3,
  });
}

/**
 * Arama ağacı (SmartArt "hiyerarşi" görünümü), dikey A4, yukarıdan aşağı.
 * Üstte aramayı başlatan; altında her grup bir sütun (lider en üstte, üyeler ağırlık sırasıyla altında). Sayfa 1-3 sütuna bölünür, her grup kendi şeridinin ortasındadır.
 * dugumler: [{id, ust, ad, grup, baslatan, sonuc, not, donus}] arama sırasıyla.
 * Renk: ulaşıldı yeşil, ulaşılamadı kırmızı (notuyla), gelemez amber. Başlangıç/bitiş saati kökte, grup liderine dönüş saati sütunun altında.
 */
function aramaAgaci({ t, ekipAdi, opAd, dugumler, ilk, son, bos, logo, antet }) {
  return new Promise((resolve, reject) => {
    const MG = 30, PW = W, PH = H;
    const doc = new PDFDocument({ size: 'A4', bufferPages: true, margins: { top: MG, bottom: MG, left: MG, right: MG }, info: { Title: t.op_pdf_call_title, Creator: 'AKEKOS', Producer: 'AKEKOS' } });
    const parcalar = []; doc.on('data', c => parcalar.push(c)); doc.on('end', () => resolve(Buffer.concat(parcalar))); doc.on('error', reject);
    doc.registerFont('r', path.join(FONT, 'LiberationSans-Regular.ttf')); doc.registerFont('b', path.join(FONT, 'LiberationSans-Bold.ttf'));
    const zaman = d => (!bos && d ? `${Y.gunAyYilMetin(d)} ${saat(d)}` : '……:……');
    const sdk = d => (!bos && d ? saat(d) : '……:……');

    const no = new Map();
    const cocuk = new Map(); dugumler.forEach(d => { const u = String(d.ust || ''); if (!cocuk.has(u)) cocuk.set(u, []); cocuk.get(u).push(d); });
    const kok = dugumler.find(d => d.baslatan) || { id: '', ad: t.arama_starter_pdf, sanal: true };
    const kokCocuk = cocuk.get(String(kok.sanal ? '' : kok.id)) || [];
    // sütunlar: gruplar (lider + üyeler) ve gruba girmeyenlerin ortak sütunu
    const sutunlar = []; const grupsuz = [];
    for (const c of kokCocuk) { const uy = cocuk.get(String(c.id)) || []; if (uy.length || c.grup) sutunlar.push({ lider: c, uyeler: uy }); else grupsuz.push(c); }
    if (grupsuz.length) sutunlar.push({ lider: null, uyeler: grupsuz });
    if (!sutunlar.length) sutunlar.push({ lider: null, uyeler: [] });
    // numara = arama sırası. Başlatan 1; grup liderleri ve grupsuzlar başlatandan paralel aranır (hepsi 2);
    // her grupta lider 2, üyeler 3, 4, 5… (gruplar birbirini beklemez, bu yüzden numaralar grup içinde sayılır)
    { const t0 = kok.sanal ? 1 : 2; if (!kok.sanal) no.set(String(kok.id), 1);
      for (const c of sutunlar) { if (c.lider) no.set(String(c.lider.id), t0); c.uyeler.forEach((m, k) => no.set(String(m.id), c.lider ? t0 + 1 + k : t0)); } }

    const filigran = () => { if (!logo) return; doc.save(); doc.opacity(0.07); try { doc.image(logo, (PW - 330) / 2, (PH - 330) / 2, { fit: [330, 330] }); } catch (e) { /* bozuk görsel */ } doc.restore(); };
    const stil = n => (bos ? ['#ffffff', '#555'] : (n.sonuc === 'geliyor' || n.sonuc === 'gelemez') ? ['#c8e6c9', '#2e7d32'] : n.sonuc === 'ulasilamadi' ? ['#ffcdd2', '#c62828'] : ['#ffffff', '#555']);
    const kutu = (n, x, y, w, h) => {
      const [f, s] = stil(n);
      doc.roundedRect(x, y, w, h, 4).lineWidth(1).fillAndStroke(f, s);
      doc.circle(x + 9, y + 9, 6.5).fill(s); doc.font('b').fontSize(7).fillColor('#fff').text(String(no.get(String(n.id))), x + 2.5, y + 6.2, { width: 13, align: 'center', lineBreak: false });
      doc.font('b').fontSize(9).fillColor('#000'); const adG = doc.widthOfString(n.ad);
      doc.text(n.ad, x + 19, y + 4, { width: w - 22, lineBreak: false, ellipsis: true });
      if (n.gorev && adG < w - 40) doc.font('r').fontSize(7).fillColor('#555').text(`(${n.gorev})`, x + 19 + adG + 3, y + 5.5, { width: w - 22 - adG - 3, lineBreak: false, ellipsis: true });
      let ty = y + 15; const alt = n.grup || '';
      if (alt) { doc.font('r').fontSize(7).fillColor('#444').text(alt, x + 19, ty, { width: w - 22, lineBreak: false, ellipsis: true }); ty += 8.5; }
      if (!bos && n.sonuc === 'gelemez') { doc.font('b').fontSize(6.5).fillColor('#2e7d32').text(t.arama_not_coming, x + 19, y + 4 + 9, { width: w - 22, align: 'right', lineBreak: false }); }
      if (!bos && n.not) doc.font('r').fontSize(7.5).fillColor(n.sonuc === 'ulasilamadi' ? '#b71c1c' : '#222').text(n.not, x + 4, ty, { width: w - 8, height: Math.max(8, y + h - 11 - ty), ellipsis: true });
      // lidere dönüş saati: herkeste görünür, boş bırakılır; yalnız grubun son ulaşılanında dolu gelir
      if (!n.sanal && !n.baslatan) doc.font('r').fontSize(6.8).fillColor('#1a4d8f').text(`${t.arama_return_time}: ${sdk(n.donus)}`, x + 4, y + h - 10, { width: w - 8, lineBreak: false });
    };
    const baslikCiz = () => {
      filigran();
      if (antet && antet.logo) { try { doc.image(antet.logo, MG, MG - 4, { fit: [40, 40] }); } catch (e) { /* bozuk logo */ } }
      if (antet && antet.ad) doc.font('b').fontSize(9).fillColor('#444').text(antet.ad, MG + 46, MG, { width: PW - 2 * MG - 92, align: 'center', lineBreak: false });
      doc.font('b').fontSize(14).fillColor('#000').text(t.op_pdf_call_title, MG + 46, MG + 12, { width: PW - 2 * MG - 92, align: 'center', lineBreak: false });
      doc.font('r').fontSize(8.5).fillColor('#333').text(`${ekipAdi} — ${opAd}`, MG + 46, MG + 30, { width: PW - 2 * MG - 92, align: 'center', lineBreak: false });
      let x = MG; const y = MG + 46;
      [['#c8e6c9', '#2e7d32', t.arama_legend_ok], ['#ffcdd2', '#c62828', t.arama_legend_no]].forEach(([f, s, e]) => { doc.rect(x, y, 9, 9).fillAndStroke(f, s); doc.font('r').fontSize(7.5).fillColor('#000').text(e, x + 12, y + 1, { lineBreak: false }); x += 84; });
    };

    const KOK_Y = MG + 66, KOK_W = 210, KOK_H = 40, BUS = 30;
    const BASLIK_Y = KOK_Y + KOK_H + 24 + BUS;           // sütun başlarının y'si
    const ALT = PH - MG - 22;
    const boxH = 46, adim = boxH + 7;
    const sayfaSutun = 3;
    let ofsetler = sutunlar.map(() => 0);   // her sütunda şimdiye dek çizilen üye sayısı
    let ilkSayfa = true;
    for (let bas = 0; bas < sutunlar.length; bas += sayfaSutun) {
      const grup = sutunlar.slice(bas, bas + sayfaSutun);
      let devam = true, parca = 0;
      while (devam) {
        if (!ilkSayfa) doc.addPage(); ilkSayfa = false; baslikCiz();
        // kök kutusu (her sayfada)
        const kx = (PW - KOK_W) / 2;
        const kn = Object.assign({ sonuc: kok.sonuc || '', not: '', grup: '' }, kok);
        if (kok.sanal) { doc.roundedRect(kx, KOK_Y, KOK_W, KOK_H, 4).lineWidth(1.4).fillAndStroke('#fff', '#555'); doc.font('b').fontSize(9.5).fillColor('#000').text(kok.ad, kx, KOK_Y + 14, { width: KOK_W, align: 'center', lineBreak: false }); } else kutu(kn, kx, KOK_Y, KOK_W, KOK_H);
        doc.font('b').fontSize(7.5).fillColor('#1a4d8f');
        doc.text(`${t.arama_start_time}: ${zaman(ilk)}    ${t.arama_end_time}: ${zaman(son)}`, MG, KOK_Y + KOK_H + 3, { width: PW - 2 * MG, align: 'center', lineBreak: false });
        const bant = (PW - 2 * MG) / grup.length;
        const busY = KOK_Y + KOK_H + 22;
        const cx = grup.map((_, i) => MG + bant * i + bant / 2);
        const bw = Math.min(bant - 18, 175);
        doc.lineWidth(1).strokeColor('#777').moveTo(PW / 2, KOK_Y + KOK_H + 14).lineTo(PW / 2, busY).stroke();
        if (grup.length > 1) doc.moveTo(cx[0], busY).lineTo(cx[cx.length - 1], busY).stroke();
        let tasan = false;
        grup.forEach((s, i) => {
          const si = bas + i, x = cx[i] - bw / 2;
          let y = BASLIK_Y;
          const ilkParca = ofsetler[si] === 0;
          if (s.lider) { doc.lineWidth(1).strokeColor('#777').moveTo(cx[i], busY).lineTo(cx[i], y).stroke(); kutu(s.lider, x, y, bw, boxH); y += boxH; }
          else { doc.lineWidth(1).strokeColor('#777').moveTo(cx[i], busY).lineTo(cx[i], y - 6).stroke(); }
          const omurga = x + 8;
          const sigan = Math.max(0, Math.floor((ALT - 22 - y - 10) / adim));
          const kalan = s.uyeler.length - ofsetler[si];
          const n = Math.min(kalan, sigan);
          if (n > 0) {
            const y0 = y + 10;
            const sonOrta = y0 + (n - 1) * adim + boxH / 2;
            doc.lineWidth(1).strokeColor('#777').moveTo(omurga, s.lider ? y : y - 6).lineTo(omurga, sonOrta).stroke();
            for (let k = 0; k < n; k++) { const m = s.uyeler[ofsetler[si] + k]; const my = y0 + k * adim; doc.lineWidth(1).strokeColor('#777').moveTo(omurga, my + boxH / 2).lineTo(x + 16, my + boxH / 2).stroke(); kutu(m, x + 16, my, bw - 16, boxH); }
            y = y0 + (n - 1) * adim + boxH;
          }
          ofsetler[si] += n;
          if (ofsetler[si] < s.uyeler.length) tasan = true;
        });
        devam = tasan; parca++;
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
