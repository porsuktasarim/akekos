'use strict';
/**
 * Operasyon Takibi — /operations
 *   GET  /                          operasyon listesi (görünür ekipler)
 *   GET  /new   POST /              yeni operasyon (ekipte en az 'duzenle')
 *   GET  /:id                       operasyon sayfası: genel, görev ceridesi, görev kadrosu, AFAD formları
 *   POST /:id                       genel bilgileri güncelle      POST /:id/archive   pasife al
 *   POST /:id/ceride                görev ceridesi saatlerini kaydet
 *   POST /:id/kadro                 kadroya ekle                  POST /:id/kadro/:kid/remove   kadrodan çıkar
 *   POST /:id/forms                 form başlat (kod, kayıt adı; tek seferlik formda mevcut açılır)
 *   GET  /:id/forms/:fid            formu doldur                  POST /:id/forms/:fid  kaydet   POST /:id/forms/:fid/remove  pasife al
 *   GET  /:id/forms/:fid/pdf        dolu çıktı (?logo=1 → AKE logosu silik arka plan)
 *   GET  /:id/blank/:kod/pdf        boş çıktı (?logo=1)
 * AFAD formlarının görünümü değişmez: orijinal şablon PDF'ine yalnız değerler yazılır (utils/formlar).
 * Yetki: ekipte 'oku' görür ve çıktı alır; 'duzenle' (Ekip Lideri) kaydeder.
 */
const express = require('express');
const mongoose = require('mongoose');
const Operasyon = require('../models/Operasyon');
const OperasyonForm = require('../models/OperasyonForm');
const Organization = require('../models/Organization');
const EkipUyelik = require('../models/EkipUyelik');
const Y = require('../utils/yetki');
const O = require('../utils/operasyon');
const F = require('../utils/formlar/tanim');
const PDF = require('../utils/formlar/pdf');
const { birimLogosu } = require('../utils/formlar/logo');

const router = express.Router();
const gecerliId = id => mongoose.isValidObjectId(id);
const tr = v => String(v == null ? '' : v);
const tarihGir = v => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
/** <input type="datetime-local"> değeri (yerel saat) */
const yerelDeger = d => { if (!d) return ''; const x = new Date(d); const i = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${i(x.getMonth() + 1)}-${i(x.getDate())}T${i(x.getHours())}:${i(x.getMinutes())}`; };

/** :id = operasyon; yetkiyi ekip düzeyine göre denetler ve req.op'a yükler */
const opGerek = (gereken) => async (req, res, next) => {
  try {
    if (!gecerliId(req.params.id)) return res.redirect('/operations');
    const op = await Operasyon.findById(req.params.id);
    if (!op) return res.redirect('/operations');
    const d = Y.ekipDuzeyi(req, op.ekip);
    if (!(d && Y.yeter(d, gereken))) { req.flash('hata', res.locals.t.yetki_err); return res.redirect('/operations'); }
    req.op = op; req.duzey = d; next();
  } catch (e) { next(e); }
};
const kim = req => (req.session && req.session.user && req.session.user.ad) || '';
const git = (res, id, sekme) => res.redirect(`/operations/${id}${sekme ? '#' + sekme : ''}`);

async function ekipSecenekleri(req, en) {
  const ids = req.yetki.tam ? null : Y.ekipIdleri(req.yetki.ekipler, en);
  return Organization.find({ kademe: 'alt_birim', aktif: true, ...(ids ? { _id: { $in: ids } } : {}) }).select('ad slug').sort('slug').lean();
}

router.get('/', async (req, res) => {
  try {
    const ids = req.yetki.tam ? null : Y.ekipIdleri(req.yetki.ekipler, 'oku');
    const liste = await Operasyon.find({ aktif: true, ...(ids ? { ekip: { $in: ids } } : {}) }).populate('ekip', 'ad').sort('-createdAt').lean();
    const duzenleyebilir = (await ekipSecenekleri(req, 'duzenle')).length > 0;
    res.render('operations/list', { baslik: res.locals.t.op_title, liste, duzenleyebilir });
  } catch (e) { req.flash('hata', e.message); res.redirect('/'); }
});

router.get('/new', async (req, res) => {
  const ekipler = await ekipSecenekleri(req, 'duzenle');
  if (!ekipler.length) { req.flash('hata', res.locals.t.op_team_none); return res.redirect('/operations'); }
  res.render('operations/form', { baslik: res.locals.t.op_new, op: null, ekipler, yerelDeger, ham: req.flash('ham')[0] || null });
});

function govdedenAlanlar(b) {
  return {
    ad: tr(b.ad).trim().slice(0, 150), afetTuru: tr(b.afetTuru).trim().slice(0, 100), bolge: tr(b.bolge).trim().slice(0, 200),
    olayZamani: tarihGir(b.olayZamani), ekipAdi: tr(b.ekipAdi).trim().slice(0, 150),
    ekipKodu: tr(b.ekipKodu).trim().toUpperCase().slice(0, 4) || 'TUR', ekipNo: tr(b.ekipNo).trim().slice(0, 10),
    varisZamani: tarihGir(b.varisZamani), ayrilisZamani: tarihGir(b.ayrilisZamani),
    gorevSektorleri: tr(b.gorevSektorleri).trim().slice(0, 500), not: tr(b.not).trim().slice(0, 2000),
  };
}

router.post('/', async (req, res) => {
  const t = res.locals.t;
  try {
    const a = govdedenAlanlar(req.body);
    if (!a.ad) { req.flash('hata', t.op_name_required); return res.redirect('/operations/new'); }
    if (!gecerliId(req.body.ekip)) return res.redirect('/operations/new');
    const org = await Organization.findOne({ _id: req.body.ekip, kademe: 'alt_birim', aktif: true }).select('ad').lean();
    const d = org && Y.ekipDuzeyi(req, org._id);
    if (!org || !(d && Y.yeter(d, 'duzenle'))) { req.flash('hata', t.yetki_err); return res.redirect('/operations'); }
    const op = await Operasyon.create({ ...a, ekip: org._id, ekipAdi: a.ekipAdi || org.ad, olusturan: kim(req) });
    req.flash('basari', t.op_created(op.ad));
    git(res, op._id);
  } catch (e) { req.flash('hata', e.message); res.redirect('/operations/new'); }
});

router.get('/:id', opGerek('oku'), async (req, res) => {
  try {
    const op = req.op, t = res.locals.t;
    const [ekip, formlar, uyeler] = await Promise.all([
      Organization.findById(op.ekip).select('ad').lean(),
      OperasyonForm.find({ operasyon: op._id, aktif: true }).sort('kod createdAt').lean(),
      EkipUyelik.find({ org: op.ekip, aktif: true }).populate('personel', 'ad soyad').lean(),
    ]);
    const kadroIds = op.kadro.map(k => k.personel);
    const Personel = require('../models/Personel');
    const kisiler = await Personel.find({ _id: { $in: kadroIds } }).select('ad soyad').lean();
    const kisiAd = new Map(kisiler.map(k => [String(k._id), `${k.ad} ${k.soyad}`]));
    const adaylar = uyeler.filter(u => u.personel).map(u => ({ id: String(u.personel._id), ad: `${u.personel.ad} ${u.personel.soyad}` })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    const cerideMap = new Map(op.ceride.map(c => [c.kod, c]));
    res.render('operations/show', {
      baslik: op.ad, op: op.toObject(), ekip, formlar, adaylar, kisiAd, cerideMap, yerelDeger, CERIDE: O.CERIDE, ROLLER: O.ROLLER, DURUMLAR: O.DURUMLAR,
      katalog: F.LISTE, duzenle: Y.yeter(req.duzey, 'duzenle'), logoVar: !!(await birimLogosu(op.ekip)),
    });
  } catch (e) { req.flash('hata', e.message); res.redirect('/operations'); }
});

router.get('/:id/edit', opGerek('duzenle'), async (req, res) => {
  const ekipler = await Organization.find({ _id: req.op.ekip }).select('ad slug').lean();
  res.render('operations/form', { baslik: res.locals.t.op_edit, op: req.op.toObject(), ekipler, yerelDeger, ham: null });
});

router.post('/:id', opGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    const a = govdedenAlanlar(req.body);
    if (!a.ad) { req.flash('hata', t.op_name_required); return res.redirect(`/operations/${req.op._id}/edit`); }
    Object.assign(req.op, a);
    if (O.DURUMLAR.includes(req.body.durum)) req.op.durum = req.body.durum;
    await req.op.save();
    req.flash('basari', t.op_updated); git(res, req.op._id);
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id); }
});

router.post('/:id/archive', opGerek('yonet'), async (req, res) => {
  req.op.aktif = false; await req.op.save();
  req.flash('basari', res.locals.t.op_archived); res.redirect('/operations');
});

/** Görev ceridesi: ceride_<kod>_b / ceride_<kod>_s alanları (datetime-local) */
router.post('/:id/ceride', opGerek('duzenle'), async (req, res) => {
  try {
    req.op.ceride = O.CERIDE.map(kod => ({ kod, baslangic: tarihGir(req.body[`b_${kod}`]), bitis: tarihGir(req.body[`s_${kod}`]) }))
      .filter(c => c.baslangic || c.bitis);
    await req.op.save();
    req.flash('basari', res.locals.t.op_ceride_saved); git(res, req.op._id, 'ceride');
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, 'ceride'); }
});

router.post('/:id/kadro', opGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    if (!gecerliId(req.body.personel)) return git(res, req.op._id, 'kadro');
    const uye = await EkipUyelik.findOne({ org: req.op.ekip, personel: req.body.personel, aktif: true }).lean();
    if (!uye) { req.flash('hata', t.yetki_err); return git(res, req.op._id, 'kadro'); }
    if (req.op.kadro.some(k => String(k.personel) === String(req.body.personel))) { req.flash('hata', t.op_crew_dup); return git(res, req.op._id, 'kadro'); }
    req.op.kadro.push({ personel: req.body.personel, rol: O.ROLLER.includes(req.body.rol) ? req.body.rol : '', telsizKodu: tr(req.body.telsizKodu).trim().slice(0, 30) });
    await req.op.save();
    req.flash('basari', t.op_crew_added); git(res, req.op._id, 'kadro');
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, 'kadro'); }
});

router.post('/:id/kadro/:kid/remove', opGerek('duzenle'), async (req, res) => {
  const k = gecerliId(req.params.kid) ? req.op.kadro.id(req.params.kid) : null;
  if (k) { k.deleteOne(); await req.op.save(); req.flash('basari', res.locals.t.op_crew_removed); }
  git(res, req.op._id, 'kadro');
});

// ── AFAD formları ────────────────────────────────────────────────────────
function formTanimi(kod) { return F.bul(kod); }

router.post('/:id/forms', opGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    const tanim = formTanimi(req.body.kod);
    if (!tanim) return git(res, req.op._id, 'formlar');
    if (!tanim.cok) {
      const var_ = await OperasyonForm.findOne({ operasyon: req.op._id, kod: tanim.kod, aktif: true }).lean();
      if (var_) { req.flash('basari', t.op_form_single); return res.redirect(`/operations/${req.op._id}/forms/${var_._id}`); }
    }
    const baslik = tr(req.body.baslik).trim().slice(0, 80);
    const degerler = O.degerleriAyikla(tanim, tanim.onDoldur ? tanim.onDoldur(O.formKaynagi(req.op)) : {});
    const f = await OperasyonForm.create({ operasyon: req.op._id, kod: tanim.kod, baslik, degerler, olusturan: kim(req) });
    req.flash('basari', t.op_form_created(baslik || t.opf[tanim.kod].ad));
    res.redirect(`/operations/${req.op._id}/forms/${f._id}`);
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, 'formlar'); }
});

async function formBul(req, res) {
  if (!gecerliId(req.params.fid)) { git(res, req.op._id, 'formlar'); return null; }
  const f = await OperasyonForm.findOne({ _id: req.params.fid, operasyon: req.op._id, aktif: true });
  const tanim = f && formTanimi(f.kod);
  if (!f || !tanim) { git(res, req.op._id, 'formlar'); return null; }
  return { f, tanim };
}

router.get('/:id/forms/:fid', opGerek('oku'), async (req, res) => {
  try {
    const x = await formBul(req, res); if (!x) return;
    res.render('operations/form-edit', { baslik: res.locals.t.opf[x.tanim.kod].ad, op: req.op.toObject(), f: x.f.toObject(), tanim: x.tanim, duzenle: Y.yeter(req.duzey, 'duzenle'), logoVar: !!(await birimLogosu(req.op.ekip)) });
  } catch (e) { req.flash('hata', e.message); res.redirect('/operations'); }
});

router.post('/:id/forms/:fid', opGerek('duzenle'), async (req, res) => {
  try {
    const x = await formBul(req, res); if (!x) return;
    x.f.degerler = O.degerleriAyikla(x.tanim, req.body);
    x.f.markModified('degerler');
    x.f.baslik = tr(req.body._baslik).trim().slice(0, 80);
    await x.f.save();
    req.flash('basari', res.locals.t.op_form_saved);
    res.redirect(`/operations/${req.op._id}/forms/${x.f._id}`);
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, 'formlar'); }
});

router.post('/:id/forms/:fid/remove', opGerek('duzenle'), async (req, res) => {
  const x = await formBul(req, res); if (!x) return;
  x.f.aktif = false; await x.f.save();
  req.flash('basari', res.locals.t.op_form_removed); git(res, req.op._id, 'formlar');
});

async function pdfGonder(req, res, tanim, degerler, ad) {
  const logo = req.query.logo === '1' ? await birimLogosu(req.op.ekip) : null;
  const buf = await PDF.olustur({ tanim, degerler, logo });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${ad}.pdf"`, 'Cache-Control': 'no-store' });
  res.send(Buffer.from(buf));
}

router.get('/:id/forms/:fid/pdf', opGerek('oku'), async (req, res) => {
  try {
    const x = await formBul(req, res); if (!x) return;
    await pdfGonder(req, res, x.tanim, x.f.degerler || {}, `${x.tanim.kod}-${x.f._id}`);
  } catch (e) { req.flash('hata', `${res.locals.t.op_pdf_err} ${e.message}`); git(res, req.op._id, 'formlar'); }
});

router.get('/:id/blank/:kod/pdf', opGerek('oku'), async (req, res) => {
  try {
    const tanim = formTanimi(req.params.kod);
    if (!tanim) return git(res, req.op._id, 'formlar');
    await pdfGonder(req, res, tanim, {}, `${tanim.kod}-bos`);
  } catch (e) { req.flash('hata', `${res.locals.t.op_pdf_err} ${e.message}`); git(res, req.op._id, 'formlar'); }
});

module.exports = router;
