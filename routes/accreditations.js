'use strict';
/**
 * Akreditasyon kayıtları (ekip = alt birim · kişi) — /accreditations
 *   GET  /                          takip: süresi dolan/yaklaşan, askıdaki, asgari üye altındaki ekipler
 *   GET  /new?ekip=ID | ?kisi=ID    yeni kayıt (yeni kayıt, aynı kapsamdaki önceki yerli kaydı kapatır)     POST /
 *   GET  /:id/edit                  düzenle (belge no, tarihler, not, dosya; hizmet alanı ve düzey değişmez)  PUT /:id
 *   POST /:id/status                askıya al / etkinleştir / iptal / çekildi (durum tarihi ve açıklama zorunlu)
 *   POST /:id/remove                hatalı kaydı pasife al (yerini açar; açıklama zorunlu)
 * Her değişiklik açıklamasıyla DegisiklikKaydi'na yazılır; tarihler elle girilir.
 *   GET  /:id/files/:fid            dosyayı göster (kimlik doğrulamalı)   POST /:id/files/:fid/remove  dosyayı pasife al
 * Akreditasyon belgeleri uploads/_ozel/akreditasyon/ altında durur; statik sunulmaz.
 * Yetki katmanı henüz yok (aşama 3B): giriş yapan herkes görür/düzenler.
 */
const express = require('express');
const mongoose = require('mongoose');
const Organization = require('../models/Organization');
const Personel = require('../models/Personel');
const HizmetAlani = require('../models/HizmetAlani');
const Akreditasyon = require('../models/Akreditasyon');
const Ayar = require('../models/Ayar');
const DegisiklikKaydi = require('../models/DegisiklikKaydi');
const D = require('../utils/degisiklik');
const B = require('../utils/belge');
const A = require('../utils/akreditasyon');
const E = require('../utils/ekip');
const Eg = require('../utils/egitim');
const EgitimTuru = require('../models/EgitimTuru');
const PersonelEgitim = require('../models/PersonelEgitim');
const { _yukle: yukle } = require('./personnelDocs');

const Y = require('../utils/yetki');
const router = express.Router();
const metin = (v, n = 300) => String(v || '').trim().slice(0, n);
const gecerliId = id => mongoose.isValidObjectId(id);

async function ayarlar() {
  const V = Ayar.VARSAYILAN;
  const n = async k => Number(await Ayar.al(k, V[k])) || V[k];
  return { yil: await n('akrYil'), yilUzatma: await n('akrYilUzatma'), uyariGun: await n('akrUyariGun'), giderGun: await n('akrGiderGun'), askiGun: await n('akrAskiGun') };
}
const donus = a => (a.hedef === 'ekip' ? `/teams/${a.org}#akreditasyon` : `/personnel/${a.personel}#akreditasyon`);
const alanlarOf = () => HizmetAlani.find({ aktif: true }).sort({ sira: 1, ad: 1 }).lean();

/** ?ekip= / ?kisi= → { hedef, org | p, ad, geri } */
async function hedefBul(src) {
  if (gecerliId(src.ekip)) {
    const org = await Organization.findOne({ _id: src.ekip, kademe: 'alt_birim' }).select('ad slug aktif').lean();
    if (org) return { hedef: 'ekip', org, ad: org.ad, geri: `/teams/${org._id}#akreditasyon` };
  }
  if (gecerliId(src.kisi)) {
    const p = await Personel.findById(src.kisi).select('ad soyad').lean();
    if (p) return { hedef: 'kisi', p, ad: `${p.ad} ${p.soyad}`, geri: `/personnel/${p._id}#akreditasyon` };
  }
  return null;
}

/** Kişisel akreditasyonda gerekli eğitimlerin durumu: { alanId: { düzey: [{ad, durum}] } } — formdaki panel için */
async function egitimVerisi(h) {
  if (!h || h.hedef !== 'kisi') return { egitimPaneli: null };
  const [alanlar, turler, kayitlar, uyariGun] = await Promise.all([
    alanlarOf(), EgitimTuru.find({ aktif: true }).lean(),
    PersonelEgitim.find({ personel: h.p._id, aktif: true }).lean(), Ayar.al('belgeUyariGun', Ayar.VARSAYILAN.belgeUyariGun),
  ]);
  const turMap = new Map(turler.map(x => [String(x._id), x])), harita = {}, engel = {};
  for (const al of alanlar) {
    engel[al._id] = !!al.egitimDenetimi; harita[al._id] = {};
    for (const d of al.duzeyler || []) harita[al._id][d.ad] = Eg.durumlar(al, d.ad, turMap, kayitlar, Number(uyariGun) || 60).map(x => ({ ad: x.tur.ad, durum: x.durum }));
  }
  return { egitimPaneli: { harita, engel } };
}
async function formVeri(h) { return { alanlar: await alanlarOf(), ...(await ayarlar()), ...(await egitimVerisi(h)), A }; }

/** Kişisel akreditasyon kaydı öncesi: seçilen düzeyin gerekli eğitimlerinden eksik olanlar. Dönüş: { engel, eksik: [ad] } */
async function egitimKontrol(h, alanId, duzey) {
  if (!h || h.hedef !== 'kisi' || !gecerliId(alanId)) return { engel: false, eksik: [] };
  const [alan, turler, kayitlar, uyariGun] = await Promise.all([
    HizmetAlani.findById(alanId).lean(), EgitimTuru.find({ aktif: true }).lean(),
    PersonelEgitim.find({ personel: h.p._id, aktif: true }).lean(), Ayar.al('belgeUyariGun', Ayar.VARSAYILAN.belgeUyariGun),
  ]);
  if (!alan) return { engel: false, eksik: [] };
  const eksik = Eg.eksikler(alan, duzey, new Map(turler.map(x => [String(x._id), x])), kayitlar, Number(uyariGun) || 60).map(x => x.tur.ad);
  return { engel: !!alan.egitimDenetimi && eksik.length > 0, eksik };
}

/** Form alanlarını okur. Dönüş: { hata } | { alanlar } */
function oku(body, t) {
  const bas = B.tarihOku(body.baslangic), bit = B.tarihOku(body.bitis);
  if (bas === undefined) return { hata: t.pdoc_err_date(body.baslangic) };
  if (bit === undefined) return { hata: t.pdoc_err_date(body.bitis) };
  if (!bas || !bit) return { hata: t.akr_err_dates };
  if (bit <= bas) return { hata: t.akr_err_order };
  return { alanlar: { belgeNo: metin(body.belgeNo, 80), baslangic: bas, bitis: bit, not: metin(body.not, 1000) } };
}

async function dosyalariIsle(files, id, t) {
  const liste = files || [];
  const kotu = liste.filter(f => !B.tipBul(f.buffer));
  if (kotu.length) return { hata: t.pdoc_err_filetype(kotu.map(f => B.temizAd(f.originalname)).join(', ')) };
  const dosyalar = [];
  for (const f of liste) dosyalar.push(await B.kaydet(id, f, 'akreditasyon'));
  return { dosyalar };
}

// ── Takip ────────────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const f = { tur: ['ekip', 'kisi'].includes(req.query.tur) ? req.query.tur : '', durum: metin(req.query.durum, 12) || 'sorun' };
    const { uyariGun } = await ayarlar();
    const q = { aktif: true, durum: f.durum === 'hepsi' ? { $in: Akreditasyon.DURUMLAR } : { $in: ['aktif', 'askida'] } };
    if (f.tur) q.hedef = f.tur;
    if (!req.yetki.tam) q.$or = [{ hedef: 'ekip', org: { $in: Object.keys(req.yetki.ekipler) } }, { hedef: 'kisi', personel: { $in: await Y.kapsamKisiler(req) } }];
    const liste = await Akreditasyon.find(q).populate('hizmetAlani', 'ad duzeyler').populate('org', 'ad slug').populate('personel', 'ad soyad').lean();
    const ekipIdleri = liste.filter(a => a.hedef === 'ekip' && a.org).map(a => a.org._id);
    const oz = ekipIdleri.length ? await E.ozetler(ekipIdleri, uyariGun) : new Map();
    let satirlar = liste.map(a => {
      const g = A.gorunen(a, uyariGun), o = a.hedef === 'ekip' && a.org ? oz.get(String(a.org._id)) : null;
      return { a, g, ad: a.hedef === 'ekip' ? (a.org ? a.org.ad : '—') : (a.personel ? `${a.personel.ad} ${a.personel.soyad}` : '—'), url: a.hedef === 'ekip' ? (a.org ? `/teams/${a.org._id}` : '#') : (a.personel ? `/personnel/${a.personel._id}` : '#'), o };
    });
    const sorunlu = s => ['doldu', 'yaklasiyor', 'askida'].includes(s.g.durum) || (s.o && s.o.altinda);
    if (f.durum === 'sorun') satirlar = satirlar.filter(sorunlu);
    else if (f.durum === 'aktif') satirlar = satirlar.filter(s => s.g.durum === 'aktif');
    const SIRA = { doldu: 0, askida: 1, yaklasiyor: 2, aktif: 3 };
    satirlar.sort((x, y) => (SIRA[x.g.durum] ?? 9) - (SIRA[y.g.durum] ?? 9) || (x.g.gun ?? 99999) - (y.g.gun ?? 99999));
    const sayac = {}; satirlar.forEach(s => { sayac[s.g.durum] = (sayac[s.g.durum] || 0) + 1; });
    const altinda = satirlar.filter(s => s.o && s.o.altinda).length;
    res.render('accreditations/list', { baslik: res.locals.t.akr_track_title, satirlar: satirlar.slice(0, 1000), sayac, altinda, filtre: f, uyariGun });
  } catch (e) { req.flash('hata', e.message); res.redirect('/'); }
});

// ── Yeni ─────────────────────────────────────────────────────────────────────
router.get('/new', Y.akrHedefGerek('duzenle'), async (req, res) => {
  const h = await hedefBul(req.query);
  if (!h) return res.redirect('/teams');
  res.render('accreditations/form', { baslik: res.locals.t.akr_new, h, a: null, ...(await formVeri(h)) });
});

router.post('/', yukle, Y.akrHedefGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    const h = await hedefBul(req.body);
    if (!h) return res.redirect('/teams');
    const r = oku(req.body, t);
    if (r.hata) { res.locals.hata = [r.hata]; return res.render('accreditations/form', { baslik: t.akr_new, h, a: null, ham: req.body, ...(await formVeri(h)) }); }
    const id = new mongoose.Types.ObjectId();
    const d = await dosyalariIsle(req.files, id, t);
    if (d.hata) { res.locals.hata = [d.hata]; return res.render('accreditations/form', { baslik: t.akr_new, h, a: null, ham: req.body, ...(await formVeri(h)) }); }
    const ek = await egitimKontrol(h, req.body.hizmetAlani, req.body.duzey);
    if (ek.engel) { res.locals.hata = [t.eg_akr_blocked(ek.eksik.join(', '))]; return res.render('accreditations/form', { baslik: t.akr_new, h, a: null, ham: req.body, ...(await formVeri(h)) }); }
    let s;
    try {
      s = await E.akrKaydet({ _id: id, ...r.alanlar, hedef: h.hedef, org: h.org && h.org._id, personel: h.p && h.p._id, hizmetAlani: req.body.hizmetAlani, duzey: req.body.duzey, dosyalar: d.dosyalar });
    } catch (e) { res.locals.hata = [e.message]; return res.render('accreditations/form', { baslik: t.akr_new, h, a: null, ham: req.body, ...(await formVeri(h)) }); }
    await D.yaz(req, { tur: 'akreditasyon', hedef: s.kayit._id, org: h.org && h.org._id, personel: h.p && h.p._id, islem: 'olustur', ozet: `${req.body.baslangic} – ${req.body.bitis}` });
    req.flash('basarili', t.akr_saved(s.kapanan, s.mentorBitti) + (ek.eksik.length ? t.eg_akr_warn(ek.eksik.join(', ')) : ''));
    res.redirect(h.geri);
  } catch (e) { req.flash('hata', t.pdoc_err_generic + e.message); res.redirect('/teams'); }
});

// ── Düzenle ──────────────────────────────────────────────────────────────────
async function kayitBul(req, res) {
  if (!gecerliId(req.params.id)) { res.redirect('/teams'); return {}; }
  const a = await Akreditasyon.findById(req.params.id).populate('hizmetAlani', 'ad duzeyler duzeyDenetimi').lean();
  if (!a) { res.redirect('/teams'); return {}; }
  return { a };
}
async function hedefOf(a) {
  return a.hedef === 'ekip' ? hedefBul({ ekip: a.org }) : hedefBul({ kisi: a.personel });
}

const gecmisOku = a => DegisiklikKaydi.find({ tur: 'akreditasyon', hedef: a._id }).sort({ tarih: -1 }).limit(50).lean();

router.get('/:id/edit', Y.akrGerek('duzenle'), async (req, res) => {
  const { a } = await kayitBul(req, res); if (!a) return;
  const h = await hedefOf(a); if (!h) return res.redirect('/teams');
  res.render('accreditations/form', { baslik: res.locals.t.akr_edit, h, a, gecmis: await gecmisOku(a), ...(await formVeri(h)) });
});

router.put('/:id', Y.akrGerek('duzenle'), yukle, async (req, res) => {
  const t = res.locals.t;
  try {
    const { a } = await kayitBul(req, res); if (!a) return;
    const h = await hedefOf(a); if (!h) return res.redirect('/teams');
    const hata = async m => { res.locals.hata = [m]; return res.render('accreditations/form', { baslik: t.akr_edit, h, a, ham: req.body, gecmis: await gecmisOku(a), ...(await formVeri(h)) }); };
    const r = oku(req.body, t); if (r.hata) return hata(r.hata);
    let aciklama; try { aciklama = D.aciklamaOku(req.body.aciklama, t); } catch (e) { return hata(e.message); }
    const d = await dosyalariIsle(req.files, a._id, t); if (d.hata) return hata(d.hata);
    const f = x => (x ? new Date(x).toISOString().slice(0, 10) : '');
    const fark = [];
    if ((a.belgeNo || '') !== r.alanlar.belgeNo) fark.push(`${t.akr_f_no}: ${a.belgeNo || '—'} → ${r.alanlar.belgeNo || '—'}`);
    if (f(a.baslangic) !== f(r.alanlar.baslangic)) fark.push(`${t.akr_f_start}: ${f(a.baslangic)} → ${f(r.alanlar.baslangic)}`);
    if (f(a.bitis) !== f(r.alanlar.bitis)) fark.push(`${t.akr_f_end}: ${f(a.bitis)} → ${f(r.alanlar.bitis)}`);
    if ((a.not || '') !== r.alanlar.not) fark.push(t.akr_f_note);
    if (d.dosyalar.length) fark.push(`${t.akr_f_files}: +${d.dosyalar.length}`);
    await Akreditasyon.updateOne({ _id: a._id }, { $set: r.alanlar, ...(d.dosyalar.length ? { $push: { dosyalar: { $each: d.dosyalar } } } : {}) });
    await D.yaz(req, { tur: 'akreditasyon', hedef: a._id, org: a.org || null, personel: a.personel || null, islem: 'duzenle', ozet: fark.join('; '), aciklama });
    req.flash('basarili', t.akr_saved(0, 0));
    res.redirect(donus(a));
  } catch (e) { req.flash('hata', t.pdoc_err_generic + e.message); res.redirect('/teams'); }
});

// ── Durum değişikliği ────────────────────────────────────────────────────────
const GECIS = { aktif: ['askida', 'iptal', 'cekildi'], askida: ['aktif', 'iptal', 'cekildi'] };
router.post('/:id/status', Y.akrGerek('yonet'), async (req, res) => {
  const t = res.locals.t;
  const { a } = await kayitBul(req, res); if (!a) return;
  const yeni = metin(req.body.durum, 10);
  try {
    if (a.aktif === false || !(GECIS[a.durum] || []).includes(yeni)) throw new Error(t.akr_err_transition);
    const aciklama = D.aciklamaOku(req.body.durumNotu, t);
    const tarih = D.tarihZorunlu(req.body.durumTarihi, t.akr_f_status_date, t);
    await Akreditasyon.updateOne({ _id: a._id }, { $set: { durum: yeni, durumTarihi: tarih, durumNotu: aciklama } });
    await D.yaz(req, { tur: 'akreditasyon', hedef: a._id, org: a.org || null, personel: a.personel || null, islem: 'durum', ozet: `${t['akr_status_' + a.durum]} → ${t['akr_status_' + yeni]} (${new Date(tarih).toISOString().slice(0, 10)})`, aciklama });
    req.flash('basarili', t.akr_status_changed(t['akr_status_' + yeni]));
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(donus(a));
});

router.post('/:id/remove', Y.akrGerek('yonet'), async (req, res) => {
  const t = res.locals.t;
  const { a } = await kayitBul(req, res); if (!a) return;
  try {
    const aciklama = D.aciklamaOku(req.body.aciklama, t);
    await Akreditasyon.updateOne({ _id: a._id }, { $set: { aktif: false } });
    await D.yaz(req, { tur: 'akreditasyon', hedef: a._id, org: a.org || null, personel: a.personel || null, islem: 'pasif', ozet: '', aciklama });
    req.flash('basarili', t.akr_removed);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(donus(a));
});

// ── Dosya sunumu (kimlik doğrulamalı) ────────────────────────────────────────
router.get('/:id/files/:fid', Y.akrGerek('oku'), async (req, res) => {
  try {
    if (![req.params.id, req.params.fid].every(gecerliId)) return res.status(404).end();
    const a = await Akreditasyon.findById(req.params.id).select('dosyalar').lean();
    const f = a && a.dosyalar.find(x => String(x._id) === req.params.fid);
    if (!f) return res.status(404).end();
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' });
    res.type(B.MIME[f.tip] || 'application/octet-stream');
    res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.ad)}`);
    res.sendFile(B.yolBul(f.yol));
  } catch (e) { res.status(404).end(); }
});

router.post('/:id/files/:fid/remove', Y.akrGerek('yonet'), async (req, res) => {
  const { a } = await kayitBul(req, res); if (!a) return;
  if (gecerliId(req.params.fid)) await Akreditasyon.updateOne({ _id: a._id }, { $set: { 'dosyalar.$[f].aktif': false } }, { arrayFilters: [{ 'f._id': new mongoose.Types.ObjectId(req.params.fid) }] });
  req.flash('basarili', res.locals.t.pdoc_file_removed);
  res.redirect(`/accreditations/${a._id}/edit`);
});

router._oku = oku;
module.exports = router;
