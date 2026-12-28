'use strict';
/**
 * Personel belgeleri (aşama 2) — /personnel altında, personel yönlendiricisinden ÖNCE bağlanır:
 *   GET  /documents                       belge takibi: süresi geçen / yaklaşan / eksik / dosyası beklenen
 *   GET  /:id/docs/new?tur=               yeni belge     POST /:id/docs
 *   GET  /:id/docs/:bid/edit              düzenle        PUT  /:id/docs/:bid
 *   POST /:id/docs/:bid/remove            belgeyi pasife al
 *   GET  /:id/docs/:bid/files/:fid        dosyayı göster (kimlik doğrulamalı; PDF/JPEG/PNG)
 *   POST /:id/docs/:bid/files/:fid/remove dosyayı pasife al (dosya saklanır)
 * Yükleme: yalnız PDF/JPEG/PNG (içerik imzasıyla), boyut sınırı Ayarlar > Genel Ayarlar'dan. Dosyalar statik sunumda değildir.
 * Yetki katmanı henüz yok: giriş yapan herkes görür (roller geldiğinde ekip kapsamına bağlanacak).
 */
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const Organization = require('../models/Organization');
const Personel = require('../models/Personel');
const BelgeTuru = require('../models/BelgeTuru');
const PersonelBelge = require('../models/PersonelBelge');
const EgitimTuru = require('../models/EgitimTuru');
const PersonelEgitim = require('../models/PersonelEgitim');
const Eg = require('../utils/egitim');
const Ayar = require('../models/Ayar');
const B = require('../utils/belge');

const Y = require('../utils/yetki');
const router = express.Router();
const metin = (v, n = 300) => String(v || '').trim().slice(0, n);
const gecerliId = id => mongoose.isValidObjectId(id);

async function sinirlar() {
  const V = Ayar.VARSAYILAN;
  return { maxMb: Number(await Ayar.al('belgeMaxMb', V.belgeMaxMb)) || V.belgeMaxMb, uyariGun: Number(await Ayar.al('belgeUyariGun', V.belgeUyariGun)) || V.belgeUyariGun };
}

/** Boyut sınırı çalışma anında Ayarlar'dan okunur. */
function yukle(req, res, next) {
  sinirlar().then(({ maxMb }) => {
    multer({ storage: multer.memoryStorage(), limits: { fileSize: maxMb * 1024 * 1024, files: 5 } }).array('belge', 5)(req, res, err => {
      if (!err) return next();
      const t = res.locals.t;
      req.flash('hata', err.code === 'LIMIT_FILE_SIZE' ? t.pdoc_err_size(maxMb) : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE' ? t.pdoc_err_count : err.message);
      res.redirect(req.get('referer') || '/personnel');
    });
  }).catch(next);
}

const turlerOf = (p) => BelgeTuru.find({ aktif: true, ...(p.tur === 'dis' ? { dis: true } : { ic: true }) }).sort({ sira: 1, ad: 1 }).lean();

/** Form alanlarını doğrular. Dönüş: { hata } veya { alanlar } */
async function oku(body, t, p, mevcutTur) {
  let tur = null;
  if (gecerliId(body.tur)) tur = await BelgeTuru.findById(body.tur).lean();
  if (mevcutTur && !tur) tur = mevcutTur;
  if (!tur) return { hata: t.pdoc_err_type };
  const verilis = B.tarihOku(body.verilisTarihi), gecerlilik = B.tarihOku(body.gecerlilik);
  if (verilis === undefined) return { hata: t.pdoc_err_date(body.verilisTarihi) };
  if (gecerlilik === undefined) return { hata: t.pdoc_err_date(body.gecerlilik) };
  if (verilis && gecerlilik && gecerlilik < verilis) return { hata: t.pdoc_err_order };
  const uygunluk = PersonelBelge.UYGUNLUK.includes(body.uygunluk) ? body.uygunluk : '';
  return { tur, alanlar: { personel: p._id, tur: tur._id, baslik: metin(body.baslik, 150), belgeNo: metin(body.belgeNo, 80), verilisTarihi: verilis, gecerlilik, uygunluk, not: metin(body.not, 1000) } };
}

/** Yüklenen dosyaları (varsa) önce doğrular, sonra yazar. Dönüş: { hata } | { dosyalar } */
async function dosyalariIsle(files, personelId, t) {
  const liste = files || [];
  const kotu = liste.filter(f => !B.tipBul(f.buffer));
  if (kotu.length) return { hata: t.pdoc_err_filetype(kotu.map(f => B.temizAd(f.originalname)).join(', ')) };
  const dosyalar = [];
  for (const f of liste) dosyalar.push(await B.kaydet(personelId, f));
  return { dosyalar };
}

const formVeri = async (p) => ({ turler: await turlerOf(p), ...(await sinirlar()), U: PersonelBelge.UYGUNLUK });

// ── Belge takibi ─────────────────────────────────────────────────────────────
router.get('/documents', async (req, res) => {
  try {
    const f = { durum: metin(req.query.durum, 12) || 'sorun', org: metin(req.query.org, 30), tur: metin(req.query.tur, 30) };
    const { uyariGun } = await sinirlar();
    const pq = { aktif: true };
    const kapsam = await Y.kapsamKisiler(req);
    if (kapsam) pq._id = { $in: kapsam };
    if (gecerliId(f.org)) pq.orgId = f.org;
    const [kisiler, turlerHepsi, orglar] = await Promise.all([
      Personel.find(pq).select('ad soyad tur orgId yedek').populate('orgId', 'ad').sort('ad soyad').collation({ locale: 'tr' }).lean(),
      BelgeTuru.find({ aktif: true }).sort({ sira: 1, ad: 1 }).lean(),
      Organization.find({ kademe: { $in: ['ake', 'alt_birim'] }, aktif: true }).select('ad').sort('ad').lean(),
    ]);
    const [belgeler0, egTurler, egKayit] = await Promise.all([
      PersonelBelge.find({ personel: { $in: kisiler.map(k => k._id) }, aktif: true }).lean(),
      EgitimTuru.find({ belgeTuru: { $ne: null } }).lean(),
      PersonelEgitim.find({ personel: { $in: kisiler.map(k => k._id) }, aktif: true }).lean(),
    ]);
    const belgeler = [...belgeler0, ...Eg.belgeKayitlari(egKayit, new Map(egTurler.map(x => [String(x._id), x])))];   // eğitim kayıtları ilgili belgenin karşılığı sayılır
    const grup = new Map();
    belgeler.forEach(b => { const k = String(b.personel); if (!grup.has(k)) grup.set(k, []); grup.get(k).push(b); });
    const satirlar = [];
    for (const k of kisiler) {
      const turler = turlerHepsi.filter(x => (k.tur === 'dis' ? x.dis : x.ic) && (!gecerliId(f.tur) || String(x._id) === f.tur));
      const o = B.ozet(turler, grup.get(String(k._id)) || [], uyariGun);
      for (const s of o.satirlar) {
        if (s.durum === 'tamam' || s.durum === 'yok') { if (f.durum !== 'hepsi') continue; }
        if (!['sorun', 'hepsi'].includes(f.durum) && s.durum !== f.durum) continue;
        const sure = s.kayitlar.map(x => x.sure).filter(x => x.gun !== null).sort((a, b) => a.gun - b.gun)[0] || null;
        satirlar.push({ k, tur: s.tur, durum: s.durum, sure, kayit: s.kayitlar.length });
      }
    }
    const SIRA = { gecmis: 0, eksik: 1, bekliyor: 2, yaklasiyor: 3, tamam: 4, yok: 5 };
    satirlar.sort((a, b) => SIRA[a.durum] - SIRA[b.durum]);
    const sayac = {}; satirlar.forEach(s => { sayac[s.durum] = (sayac[s.durum] || 0) + 1; });
    res.render('personnel/documents', { baslik: res.locals.t.pdoc_track_title, satirlar: satirlar.slice(0, 1000), kesildi: satirlar.length > 1000, sayac, filtre: f, orglar, turler: turlerHepsi, uyariGun });
  } catch (e) { req.flash('hata', e.message); res.redirect('/personnel'); }
});

// ── Yeni belge ───────────────────────────────────────────────────────────────
async function kisiBul(req, res) {
  if (!gecerliId(req.params.id)) { res.redirect('/personnel'); return null; }
  const p = await Personel.findById(req.params.id).select('ad soyad tur').lean();
  if (!p) { res.redirect('/personnel'); return null; }
  return p;
}

router.get('/:id/docs/new', Y.kisiGerek('duzenle'), async (req, res) => {
  const p = await kisiBul(req, res); if (!p) return;
  res.render('personnel/doc-form', { baslik: res.locals.t.pdoc_new, p, b: null, secili: metin(req.query.tur, 30), ...(await formVeri(p)) });
});

router.post('/:id/docs', Y.kisiGerek('duzenle'), yukle, async (req, res) => {
  const t = res.locals.t;
  try {
    const p = await kisiBul(req, res); if (!p) return;
    const r = await oku(req.body, t, p);
    const d = r.hata ? r : await dosyalariIsle(req.files, p._id, t);
    if (d.hata) { res.locals.hata = [d.hata]; return res.render('personnel/doc-form', { baslik: t.pdoc_new, p, b: null, ham: req.body, secili: metin(req.body.tur, 30), ...(await formVeri(p)) }); }
    const b = await PersonelBelge.create({ ...r.alanlar, dosyalar: d.dosyalar });
    req.flash('basarili', d.dosyalar.length ? t.pdoc_saved : t.pdoc_saved_wait);
    res.redirect('/personnel/' + p._id + '#belgeler');
  } catch (e) { req.flash('hata', t.pdoc_err_generic + e.message); res.redirect('/personnel/' + req.params.id); }
});

// ── Düzenle ──────────────────────────────────────────────────────────────────
async function belgeBul(req, res) {
  const p = await kisiBul(req, res); if (!p) return {};
  if (!gecerliId(req.params.bid)) { res.redirect('/personnel/' + p._id); return {}; }
  const b = await PersonelBelge.findOne({ _id: req.params.bid, personel: p._id }).lean();
  if (!b) { res.redirect('/personnel/' + p._id); return {}; }
  return { p, b };
}

router.get('/:id/docs/:bid/edit', Y.kisiGerek('duzenle'), async (req, res) => {
  const { p, b } = await belgeBul(req, res); if (!b) return;
  res.render('personnel/doc-form', { baslik: res.locals.t.pdoc_edit, p, b, secili: String(b.tur), ...(await formVeri(p)) });
});

router.put('/:id/docs/:bid', Y.kisiGerek('duzenle'), yukle, async (req, res) => {
  const t = res.locals.t;
  try {
    const { p, b } = await belgeBul(req, res); if (!b) return;
    req.body.tur = String(b.tur);          // tür sonradan değişmez
    const r = await oku(req.body, t, p);
    const d = r.hata ? r : await dosyalariIsle(req.files, p._id, t);
    if (d.hata) { res.locals.hata = [d.hata]; return res.render('personnel/doc-form', { baslik: t.pdoc_edit, p, b, ham: req.body, secili: String(b.tur), ...(await formVeri(p)) }); }
    const set = { ...r.alanlar }; delete set.personel; delete set.tur;
    await PersonelBelge.updateOne({ _id: b._id }, { $set: set, ...(d.dosyalar.length ? { $push: { dosyalar: { $each: d.dosyalar } } } : {}) });
    req.flash('basarili', t.pdoc_saved);
    res.redirect('/personnel/' + p._id + '#belgeler');
  } catch (e) { req.flash('hata', t.pdoc_err_generic + e.message); res.redirect('/personnel/' + req.params.id); }
});

router.post('/:id/docs/:bid/remove', Y.kisiGerek('yonet'), async (req, res) => {
  const { p, b } = await belgeBul(req, res); if (!b) return;
  await PersonelBelge.updateOne({ _id: b._id }, { $set: { aktif: false } });
  req.flash('basarili', res.locals.t.pdoc_removed);
  res.redirect('/personnel/' + p._id + '#belgeler');
});

// ── Dosya sunumu (kimlik doğrulamalı) ────────────────────────────────────────
router.get('/:id/docs/:bid/files/:fid', Y.kisiGerek('oku'), async (req, res) => {
  try {
    if (![req.params.id, req.params.bid, req.params.fid].every(gecerliId)) return res.status(404).end();
    const b = await PersonelBelge.findOne({ _id: req.params.bid, personel: req.params.id }).select('dosyalar').lean();
    const f = b && b.dosyalar.find(x => String(x._id) === req.params.fid);
    if (!f) return res.status(404).end();
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' });
    res.type(B.MIME[f.tip] || 'application/octet-stream');
    res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.ad)}`);
    res.sendFile(B.yolBul(f.yol));
  } catch (e) { res.status(404).end(); }
});

router.post('/:id/docs/:bid/files/:fid/remove', Y.kisiGerek('yonet'), async (req, res) => {
  const { p, b } = await belgeBul(req, res); if (!b) return;
  if (gecerliId(req.params.fid)) await PersonelBelge.updateOne({ _id: b._id }, { $set: { 'dosyalar.$[f].aktif': false } }, { arrayFilters: [{ 'f._id': new mongoose.Types.ObjectId(req.params.fid) }] });
  req.flash('basarili', res.locals.t.pdoc_file_removed);
  res.redirect(`/personnel/${p._id}/docs/${b._id}/edit`);
});

router._oku = oku; router._dosyalariIsle = dosyalariIsle; router._yukle = yukle;   // test için
module.exports = router;
