'use strict';
/**
 * Kişi eğitim kayıtları — /personnel altında, personel yönlendiricisinden ÖNCE bağlanır:
 *   GET  /:id/egitim/new?tur=            yeni eğitim kaydı        POST /:id/egitim
 *   GET  /:id/egitim/:eid/edit           düzenle                  PUT  /:id/egitim/:eid
 *   POST /:id/egitim/:eid/remove         kaydı pasife al (yonet)
 *   GET  /:id/egitim/:eid/files/:fid     sertifikayı göster (kimlik doğrulamalı; PDF/JPEG/PNG)
 *   POST /:id/egitim/:eid/files/:fid/remove  dosyayı pasife al (dosya saklanır; yonet)
 * Sertifika dosyaları uploads/_ozel/egitim/<kayıt>/ altındadır, statik sunulmaz. Eğitim türleri Ayarlar › Eğitim Türleri'ndedir.
 * Türü bir belge türüne bağlıysa kayıt personel belge kontrol listesinde o belge türünün karşılığı sayılır.
 */
const express = require('express');
const mongoose = require('mongoose');
const Personel = require('../models/Personel');
const EgitimTuru = require('../models/EgitimTuru');
const PersonelEgitim = require('../models/PersonelEgitim');
const B = require('../utils/belge');
const Y = require('../utils/yetki');
const { _yukle: yukle } = require('./personnelDocs');

const router = express.Router();
const metin = (v, n = 300) => String(v || '').trim().slice(0, n);
const gecerliId = id => mongoose.isValidObjectId(id);

const turler = (ek) => EgitimTuru.find({ $or: [{ aktif: true }, ...(ek ? [{ _id: ek }] : [])] }).populate('belgeTuru', 'ad').sort({ sira: 1, ad: 1 }).lean();

async function kisiBul(req, res) {
  if (!gecerliId(req.params.id)) { res.redirect('/personnel'); return null; }
  const p = await Personel.findById(req.params.id).select('ad soyad tur').lean();
  if (!p) { res.redirect('/personnel'); return null; }
  return p;
}
async function kayitBul(req, res) {
  const p = await kisiBul(req, res); if (!p) return {};
  if (!gecerliId(req.params.eid)) { res.redirect('/personnel/' + p._id + '#egitimler'); return {}; }
  const e = await PersonelEgitim.findOne({ _id: req.params.eid, personel: p._id }).lean();
  if (!e) { res.redirect('/personnel/' + p._id + '#egitimler'); return {}; }
  return { p, e };
}

/** Form alanlarını doğrular. Dönüş: { hata } | { tur, alanlar } */
async function oku(body, t, p, mevcutTur) {
  let tur = gecerliId(body.tur) ? await EgitimTuru.findOne({ _id: body.tur, ...(mevcutTur ? {} : { aktif: true }) }).lean() : null;
  if (mevcutTur && !tur) tur = mevcutTur;
  if (!tur) return { hata: t.eg_err_type };
  const tarih = B.tarihOku(body.tarih), gecerlilik = B.tarihOku(body.gecerlilik);
  if (tarih === undefined) return { hata: t.pdoc_err_date(body.tarih) };
  if (gecerlilik === undefined) return { hata: t.pdoc_err_date(body.gecerlilik) };
  if (!tarih) return { hata: t.eg_err_date_req };
  if (gecerlilik && gecerlilik < tarih) return { hata: t.pdoc_err_order };
  if (tur.sureli && !gecerlilik) return { hata: t.eg_err_valid_req(tur.ad) };
  let saat = null;
  if (String(body.saat || '').trim() !== '') { saat = Number(String(body.saat).replace(',', '.')); if (!(saat >= 0 && saat <= 9999)) return { hata: t.eg_err_hours }; }
  return { tur, alanlar: { personel: p._id, tur: tur._id, tarih, gecerlilik, veren: metin(body.veren, 150), saat, belgeNo: metin(body.belgeNo, 80), not: metin(body.not, 1000) } };
}

async function dosyalariIsle(files, kayitId, t) {
  const liste = files || [];
  const kotu = liste.filter(f => !B.tipBul(f.buffer));
  if (kotu.length) return { hata: t.pdoc_err_filetype(kotu.map(f => B.temizAd(f.originalname)).join(', ')) };
  const dosyalar = [];
  for (const f of liste) dosyalar.push(await B.kaydet(kayitId, f, 'egitim'));
  return { dosyalar };
}

const formVeri = async (ek) => ({ turler: await turler(ek), maxMb: Number(await require('../models/Ayar').al('belgeMaxMb', 10)) || 10 });

router.get('/:id/egitim/new', Y.kisiGerek('duzenle'), async (req, res) => {
  const p = await kisiBul(req, res); if (!p) return;
  res.render('personnel/egitim-form', { baslik: res.locals.t.eg_new, p, e: null, secili: metin(req.query.tur, 30), ...(await formVeri()) });
});

router.post('/:id/egitim', Y.kisiGerek('duzenle'), yukle, async (req, res) => {
  const t = res.locals.t;
  try {
    const p = await kisiBul(req, res); if (!p) return;
    const r = await oku(req.body, t, p);
    const id = new mongoose.Types.ObjectId();
    const d = r.hata ? r : await dosyalariIsle(req.files, id, t);
    if (d.hata) { res.locals.hata = [d.hata]; return res.render('personnel/egitim-form', { baslik: t.eg_new, p, e: null, ham: req.body, secili: metin(req.body.tur, 30), ...(await formVeri()) }); }
    await PersonelEgitim.create({ _id: id, ...r.alanlar, dosyalar: d.dosyalar });
    req.flash('basarili', d.dosyalar.length ? t.eg_saved : t.eg_saved_wait);
    res.redirect('/personnel/' + p._id + '#egitimler');
  } catch (e) { req.flash('hata', t.pdoc_err_generic + e.message); res.redirect('/personnel/' + req.params.id); }
});

router.get('/:id/egitim/:eid/edit', Y.kisiGerek('duzenle'), async (req, res) => {
  const { p, e } = await kayitBul(req, res); if (!e) return;
  res.render('personnel/egitim-form', { baslik: res.locals.t.eg_edit, p, e, secili: String(e.tur), ...(await formVeri(e.tur)) });
});

router.put('/:id/egitim/:eid', Y.kisiGerek('duzenle'), yukle, async (req, res) => {
  const t = res.locals.t;
  try {
    const { p, e } = await kayitBul(req, res); if (!e) return;
    req.body.tur = String(e.tur);   // tür sonradan değişmez
    const mevcutTur = await EgitimTuru.findById(e.tur).lean();
    const r = await oku(req.body, t, p, mevcutTur);
    const d = r.hata ? r : await dosyalariIsle(req.files, e._id, t);
    if (d.hata) { res.locals.hata = [d.hata]; return res.render('personnel/egitim-form', { baslik: t.eg_edit, p, e, ham: req.body, secili: String(e.tur), ...(await formVeri(e.tur)) }); }
    const set = { ...r.alanlar }; delete set.personel; delete set.tur;
    await PersonelEgitim.updateOne({ _id: e._id }, { $set: set, ...(d.dosyalar.length ? { $push: { dosyalar: { $each: d.dosyalar } } } : {}) });
    req.flash('basarili', t.eg_saved);
    res.redirect('/personnel/' + p._id + '#egitimler');
  } catch (x) { req.flash('hata', t.pdoc_err_generic + x.message); res.redirect('/personnel/' + req.params.id); }
});

router.post('/:id/egitim/:eid/remove', Y.kisiGerek('yonet'), async (req, res) => {
  const { p, e } = await kayitBul(req, res); if (!e) return;
  await PersonelEgitim.updateOne({ _id: e._id }, { $set: { aktif: false } });
  req.flash('basarili', res.locals.t.eg_removed);
  res.redirect('/personnel/' + p._id + '#egitimler');
});

router.get('/:id/egitim/:eid/files/:fid', Y.kisiGerek('oku'), async (req, res) => {
  try {
    if (![req.params.id, req.params.eid, req.params.fid].every(gecerliId)) return res.status(404).end();
    const e = await PersonelEgitim.findOne({ _id: req.params.eid, personel: req.params.id }).select('dosyalar').lean();
    const f = e && e.dosyalar.find(x => String(x._id) === req.params.fid);
    if (!f) return res.status(404).end();
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' });
    res.type(B.MIME[f.tip] || 'application/octet-stream');
    res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.ad)}`);
    res.sendFile(B.yolBul(f.yol), err => { if (err && !res.headersSent) res.status(404).end(); });
  } catch (e) { res.status(404).end(); }
});

router.post('/:id/egitim/:eid/files/:fid/remove', Y.kisiGerek('yonet'), async (req, res) => {
  const { p, e } = await kayitBul(req, res); if (!e) return;
  if (gecerliId(req.params.fid)) await PersonelEgitim.updateOne({ _id: e._id }, { $set: { 'dosyalar.$[f].aktif': false } }, { arrayFilters: [{ 'f._id': new mongoose.Types.ObjectId(req.params.fid) }] });
  req.flash('basarili', res.locals.t.pdoc_file_removed);
  res.redirect(`/personnel/${p._id}/egitim/${e._id}/edit`);
});

router._oku = oku;   // test için
module.exports = router;
