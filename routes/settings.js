const express = require('express');
const router = express.Router();
const BirimTuru = require('../models/BirimTuru');
const Org = require('../models/Organization');
const BelgeTuru = require('../models/BelgeTuru');
const HizmetAlani = require('../models/HizmetAlani');
const EgitimTuru = require('../models/EgitimTuru');
const PersonelEgitim = require('../models/PersonelEgitim');
const mongoose = require('mongoose');
const EkipGorevi = require('../models/EkipGorevi');
const EkipUyelik = require('../models/EkipUyelik');
const Ayar = require('../models/Ayar');
const KkdKalemi = require('../models/KkdKalemi');
const KkdZimmet = require('../models/KkdZimmet');
const KkdStok = require('../models/KkdStok');
const { tarihOku } = require('../utils/belge');

function kodUret(ad) {
  return String(ad).toLocaleLowerCase('tr-TR').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'tur';
}

// Ayarlar sayfaları ortak: üst çubukta "Ayarlar" geri bağlantısı gösterilir
router.use((req, res, next) => { res.locals.ayarGeri = req.path !== '/'; next(); });

router.get('/', (req, res) => res.render('settings/index', { baslik: res.locals.t.set_hub_title }));
router.get('/general', (req, res) => res.redirect('/settings/personnel'));

router.get('/unit-types', async (req, res) => {
  try {
    const turler = await BirimTuru.find().sort({ sira: 1, ad: 1 }).lean();
    const ad = new Map(turler.map(x => [String(x._id), x.ad]));
    const sayilar = await Org.aggregate([{ $group: { _id: '$birimTuru', n: { $sum: 1 } } }]);
    const sayi = new Map(sayilar.map(x => [String(x._id), x.n]));
    turler.forEach(x => {
      x.ustAd = (x.ust || []).map(id => ad.get(String(id))).filter(Boolean);
      x.altAd = turler.filter(y => (y.ust || []).some(id => String(id) === String(x._id))).map(y => y.ad);
      x.kayit = sayi.get(String(x._id)) || 0;
    });
    res.render('settings/unit-types', { baslik: res.locals.t.set_ut_title, turler });
  } catch (e) { req.flash('hata', e.message); res.redirect('/'); }
});

router.get('/unit-types/new', async (req, res) => {
  const diger = await BirimTuru.find().sort({ sira: 1, ad: 1 }).lean();
  res.render('settings/unit-type-form', { baslik: res.locals.t.set_ut_new, tur: null, diger });
});

router.post('/unit-types', async (req, res) => {
  const t = res.locals.t;
  try {
    const { ad, sonek, uyari, sira } = req.body;
    let ust = req.body.ust || []; if (!Array.isArray(ust)) ust = [ust];
    let kod = kodUret(ad), i = 1;
    while (await BirimTuru.exists({ kod })) kod = kodUret(ad) + '_' + (++i);
    await BirimTuru.create({ kod, ad: ad.trim(), sonek: (sonek || '').trim(), uyari: (uyari || '').trim(), ust, sira: Number(sira) || 100 });
    req.flash('basarili', t.set_ut_saved);
    res.redirect('/settings/unit-types');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/unit-types/new'); }
});

router.get('/unit-types/:id/edit', async (req, res) => {
  const tur = await BirimTuru.findById(req.params.id).lean();
  if (!tur) return res.redirect('/settings/unit-types');
  const diger = await BirimTuru.find({ _id: { $ne: tur._id } }).sort({ sira: 1, ad: 1 }).lean();
  res.render('settings/unit-type-form', { baslik: res.locals.t.set_ut_edit, tur, diger });
});

router.put('/unit-types/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const tur = await BirimTuru.findById(req.params.id);
    if (!tur) return res.redirect('/settings/unit-types');
    let ust = req.body.ust || []; if (!Array.isArray(ust)) ust = [ust];
    tur.ad = req.body.ad.trim();
    tur.sonek = (req.body.sonek || '').trim();
    tur.uyari = (req.body.uyari || '').trim();
    tur.sira = Number(req.body.sira) || 100;
    tur.ust = ust.filter(id => String(id) !== String(tur._id));
    await tur.save();
    req.flash('basarili', t.set_ut_saved);
    res.redirect('/settings/unit-types');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/unit-types/' + req.params.id + '/edit'); }
});

router.post('/unit-types/:id/toggle', async (req, res) => {
  const t = res.locals.t;
  try {
    const tur = await BirimTuru.findById(req.params.id);
    if (!tur) return res.redirect('/settings/unit-types');
    if (tur.aktif) {
      if (tur.sistem) { req.flash('hata', t.set_ut_sys_no_off); return res.redirect('/settings/unit-types'); }
      if (await Org.exists({ birimTuru: tur._id })) { req.flash('hata', t.set_ut_in_use); return res.redirect('/settings/unit-types'); }
    }
    tur.aktif = !tur.aktif;
    await tur.save();
    req.flash('basarili', t.set_ut_toggled(tur.ad, tur.aktif));
  } catch (e) { req.flash('hata', e.message); }
  res.redirect('/settings/unit-types');
});

// ─── Belge türleri ────────────────────────────────────────────────────────────
const isaret = v => v === 'on' || v === '1' || v === true;
router.get('/doc-types', async (req, res) => {
  const liste = await BelgeTuru.find().sort({ sira: 1, ad: 1 }).lean();
  res.render('settings/doc-types', { baslik: res.locals.t.set_dt_title, liste });
});
router.get('/doc-types/new', (req, res) => res.render('settings/doc-type-form', { baslik: res.locals.t.set_dt_new, x: null }));
router.post('/doc-types', async (req, res) => {
  const t = res.locals.t;
  try {
    const { ad, sira } = req.body;
    if (!String(ad || '').trim()) throw new Error(t.set_dt_err_name);
    let kod = kodUret(ad), i = 1;
    while (await BelgeTuru.exists({ kod })) kod = kodUret(ad) + '_' + (++i);
    await BelgeTuru.create({ kod, ad: ad.trim(), sira: Number(sira) || 100, zorunlu: isaret(req.body.zorunlu), sureli: isaret(req.body.sureli), ic: isaret(req.body.ic), dis: isaret(req.body.dis) });
    req.flash('basarili', t.set_dt_saved);
    res.redirect('/settings/doc-types');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/doc-types/new'); }
});
router.get('/doc-types/:id/edit', async (req, res) => {
  const x = await BelgeTuru.findById(req.params.id).lean();
  if (!x) return res.redirect('/settings/doc-types');
  res.render('settings/doc-type-form', { baslik: res.locals.t.set_dt_edit, x });
});
router.put('/doc-types/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const x = await BelgeTuru.findById(req.params.id);
    if (!x) return res.redirect('/settings/doc-types');
    if (!String(req.body.ad || '').trim()) throw new Error(t.set_dt_err_name);
    Object.assign(x, { ad: req.body.ad.trim(), sira: Number(req.body.sira) || 100, zorunlu: isaret(req.body.zorunlu), sureli: isaret(req.body.sureli), ic: isaret(req.body.ic), dis: isaret(req.body.dis) });
    await x.save();
    req.flash('basarili', t.set_dt_saved);
    res.redirect('/settings/doc-types');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/doc-types/' + req.params.id + '/edit'); }
});
router.post('/doc-types/:id/toggle', async (req, res) => {
  const x = await BelgeTuru.findById(req.params.id);
  if (x) { x.aktif = !x.aktif; await x.save(); req.flash('basarili', res.locals.t.set_toggled(x.ad, x.aktif)); }
  res.redirect('/settings/doc-types');
});

// ─── Eğitim türleri ───────────────────────────────────────────────────────────
async function egitimAlanlari(body, t, mevcutId) {
  const ad = String(body.ad || '').trim();
  if (!ad) throw new Error(t.set_eg_err_name);
  if (await EgitimTuru.exists({ ad, ...(mevcutId ? { _id: { $ne: mevcutId } } : {}) })) throw new Error(t.set_eg_err_dup);
  let belgeTuru = null;
  if (body.belgeTuru) {
    if (!mongoose.isValidObjectId(body.belgeTuru) || !(await BelgeTuru.exists({ _id: body.belgeTuru }))) throw new Error(t.set_eg_err_doc);
    belgeTuru = body.belgeTuru;
  }
  let gecerlilikYil = null;
  if (String(body.gecerlilikYil || '').trim() !== '') { gecerlilikYil = Number(body.gecerlilikYil); if (!Number.isInteger(gecerlilikYil) || gecerlilikYil < 1 || gecerlilikYil > 20) throw new Error(t.set_eg_err_year); }
  return { ad, aciklama: String(body.aciklama || '').trim().slice(0, 500), belgeTuru, zorunlu: isaret(body.zorunlu), sureli: isaret(body.sureli), karekodda: isaret(body.karekodda), gecerlilikYil, sira: Number(body.sira) || 100 };
}
router.get('/training-types', async (req, res) => {
  const [liste, sayilar, kullanim] = await Promise.all([
    EgitimTuru.find().populate('belgeTuru', 'ad').sort({ sira: 1, ad: 1 }).lean(),
    PersonelEgitim.aggregate([{ $match: { aktif: true } }, { $group: { _id: '$tur', n: { $addToSet: '$personel' } } }]),
    HizmetAlani.find({ aktif: true }).select('ad duzeyler').lean(),
  ]);
  const kisi = new Map(sayilar.map(x => [String(x._id), x.n.length]));
  liste.forEach(x => {
    x.kisi = kisi.get(String(x._id)) || 0;
    x.gerekliDuzeyler = [];
    kullanim.forEach(a => (a.duzeyler || []).forEach(d => { if ((d.gerekliEgitimler || []).some(id => String(id) === String(x._id))) x.gerekliDuzeyler.push(d.ad ? `${a.ad} · ${d.ad}` : a.ad); }));
  });
  res.render('settings/training-types', { baslik: res.locals.t.set_eg_title, liste });
});
router.get('/training-types/new', async (req, res) => res.render('settings/training-type-form', { baslik: res.locals.t.set_eg_new, x: null, belgeler: await BelgeTuru.find({ aktif: true }).sort({ sira: 1, ad: 1 }).lean() }));
router.post('/training-types', async (req, res) => {
  const t = res.locals.t;
  try { await EgitimTuru.create(await egitimAlanlari(req.body, t)); req.flash('basarili', t.set_eg_saved); res.redirect('/settings/training-types'); }
  catch (e) { req.flash('hata', e.message); res.redirect('/settings/training-types/new'); }
});
router.get('/training-types/:id/edit', async (req, res) => {
  const x = mongoose.isValidObjectId(req.params.id) ? await EgitimTuru.findById(req.params.id).lean() : null;
  if (!x) return res.redirect('/settings/training-types');
  res.render('settings/training-type-form', { baslik: res.locals.t.set_eg_edit, x, belgeler: await BelgeTuru.find({ $or: [{ aktif: true }, { _id: x.belgeTuru }] }).sort({ sira: 1, ad: 1 }).lean() });
});
router.put('/training-types/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const x = await EgitimTuru.findById(req.params.id);
    if (!x) return res.redirect('/settings/training-types');
    Object.assign(x, await egitimAlanlari(req.body, t, x._id));
    await x.save(); req.flash('basarili', t.set_eg_saved); res.redirect('/settings/training-types');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/training-types/' + req.params.id + '/edit'); }
});
router.post('/training-types/:id/toggle', async (req, res) => {
  const x = mongoose.isValidObjectId(req.params.id) ? await EgitimTuru.findById(req.params.id) : null;
  if (x) { x.aktif = !x.aktif; await x.save(); req.flash('basarili', res.locals.t.set_toggled(x.ad, x.aktif)); }
  res.redirect('/settings/training-types');
});

// ─── Hizmet alanları (akreditasyon) ───────────────────────────────────────────
/** "hafif:20, orta:30, ağır:40" → [{ ad, asgariUye }] (düşükten yükseğe; ":sayı" isteğe bağlı) */
function duzeyListesi(metin, t) {
  const out = [], goruldu = new Set();
  for (const parca of String(metin || '').split(',').map(x => x.trim()).filter(Boolean)) {
    const i = parca.lastIndexOf(':');
    let ad = parca, n = null;
    if (i >= 0) {
      ad = parca.slice(0, i).trim();
      const sayi = parca.slice(i + 1).trim();
      if (sayi !== '') { if (!/^\d{1,5}$/.test(sayi)) throw new Error(t.set_sa_err_level(parca)); n = Number(sayi); }
    }
    if (!ad) throw new Error(t.set_sa_err_level(parca));
    const k = ad.toLocaleLowerCase('tr-TR');
    if (goruldu.has(k)) continue;
    goruldu.add(k); out.push({ ad, asgariUye: n });
  }
  return out;
}
router.get('/service-areas', async (req, res) => {
  const liste = await HizmetAlani.find().sort({ sira: 1, ad: 1 }).lean();
  res.render('settings/service-areas', { baslik: res.locals.t.set_sa_title, liste });
});
/** Formdaki gerekli_<i>[] alanlarını düzeylere işler (i = düzeyin yazım sırası) */
async function gerekliEgitimleriIsle(duzeyler, body) {
  const gecerli = new Set((await EgitimTuru.find({ aktif: true }).select('_id').lean()).map(x => String(x._id)));
  duzeyler.forEach((d, i) => { d.gerekliEgitimler = [...new Set([].concat(body['gerekli_' + i] || []).map(String))].filter(id => gecerli.has(id)); });
  return duzeyler;
}
const alanFormVeri = async () => ({ egitimler: await EgitimTuru.find({ aktif: true }).sort({ sira: 1, ad: 1 }).select('ad').lean() });
router.get('/service-areas/new', async (req, res) => res.render('settings/service-area-form', { baslik: res.locals.t.set_sa_new, x: null, ...(await alanFormVeri()) }));
router.post('/service-areas', async (req, res) => {
  const t = res.locals.t;
  try {
    const ad = String(req.body.ad || '').trim();
    if (!ad) throw new Error(t.set_sa_err_name);
    if (await HizmetAlani.exists({ ad })) throw new Error(t.set_sa_err_dup);
    await HizmetAlani.create({ ad, duzeyler: await gerekliEgitimleriIsle(duzeyListesi(req.body.duzeyler, t), req.body), duzeyDenetimi: isaret(req.body.duzeyDenetimi), egitimDenetimi: isaret(req.body.egitimDenetimi), sira: Number(req.body.sira) || 100 });
    req.flash('basarili', t.set_sa_saved);
    res.redirect('/settings/service-areas');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/service-areas/new'); }
});
router.get('/service-areas/:id/edit', async (req, res) => {
  const x = await HizmetAlani.findById(req.params.id).lean();
  if (!x) return res.redirect('/settings/service-areas');
  res.render('settings/service-area-form', { baslik: res.locals.t.set_sa_edit, x, ...(await alanFormVeri()) });
});
router.put('/service-areas/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const x = await HizmetAlani.findById(req.params.id);
    if (!x) return res.redirect('/settings/service-areas');
    const ad = String(req.body.ad || '').trim();
    if (!ad) throw new Error(t.set_sa_err_name);
    if (await HizmetAlani.exists({ ad, _id: { $ne: x._id } })) throw new Error(t.set_sa_err_dup);
    Object.assign(x, { ad, duzeyler: await gerekliEgitimleriIsle(duzeyListesi(req.body.duzeyler, t), req.body), duzeyDenetimi: isaret(req.body.duzeyDenetimi), egitimDenetimi: isaret(req.body.egitimDenetimi), sira: Number(req.body.sira) || 100 });
    await x.save();
    req.flash('basarili', t.set_sa_saved);
    res.redirect('/settings/service-areas');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/service-areas/' + req.params.id + '/edit'); }
});
router.post('/service-areas/:id/toggle', async (req, res) => {
  const x = await HizmetAlani.findById(req.params.id);
  if (x) { x.aktif = !x.aktif; await x.save(); req.flash('basarili', res.locals.t.set_toggled(x.ad, x.aktif)); }
  res.redirect('/settings/service-areas');
});

// ─── Ekip görevleri (alt birim üyeliğinde) ────────────────────────────────────
const enFazlaOku = (v, t) => {
  const s = String(v || '').trim(); if (!s) return null;
  const n = Number(s); if (!Number.isInteger(n) || n < 1 || n > 999) throw new Error(t.set_tr_err_max);
  return n;
};
const yetkiOku = v => (['yok', 'duzenle', 'yonet'].includes(v) ? v : 'yok');
router.get('/team-roles', async (req, res) => {
  const liste = await EkipGorevi.find().sort({ sira: 1, ad: 1 }).lean();
  const sayi = await EkipUyelik.aggregate([{ $match: { aktif: true } }, { $unwind: '$gorevler' }, { $group: { _id: '$gorevler', n: { $sum: 1 } } }]);
  const m = new Map(sayi.map(x => [String(x._id), x.n]));
  liste.forEach(x => { x.kisi = m.get(String(x._id)) || 0; });
  res.render('settings/team-roles', { baslik: res.locals.t.set_tr_title, liste });
});
router.get('/team-roles/new', (req, res) => res.render('settings/team-role-form', { baslik: res.locals.t.set_tr_new, x: null }));
router.post('/team-roles', async (req, res) => {
  const t = res.locals.t;
  try {
    const ad = String(req.body.ad || '').trim();
    if (!ad) throw new Error(t.set_tr_err_name);
    if (await EkipGorevi.exists({ ad })) throw new Error(t.set_tr_err_dup);
    await EkipGorevi.create({ ad, enFazla: enFazlaOku(req.body.enFazla, t), sira: Number(req.body.sira) || 100, yetki: yetkiOku(req.body.yetki) });
    req.flash('basarili', t.set_tr_saved);
    res.redirect('/settings/team-roles');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/team-roles/new'); }
});
router.get('/team-roles/:id/edit', async (req, res) => {
  const x = require('mongoose').isValidObjectId(req.params.id) ? await EkipGorevi.findById(req.params.id).lean() : null;
  if (!x) return res.redirect('/settings/team-roles');
  res.render('settings/team-role-form', { baslik: res.locals.t.set_tr_edit, x });
});
router.put('/team-roles/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const x = require('mongoose').isValidObjectId(req.params.id) ? await EkipGorevi.findById(req.params.id) : null;
    if (!x) return res.redirect('/settings/team-roles');
    const ad = String(req.body.ad || '').trim();
    if (!ad) throw new Error(t.set_tr_err_name);
    if (await EkipGorevi.exists({ ad, _id: { $ne: x._id } })) throw new Error(t.set_tr_err_dup);
    Object.assign(x, { ad, enFazla: enFazlaOku(req.body.enFazla, t), sira: Number(req.body.sira) || 100, yetki: yetkiOku(req.body.yetki) });
    await x.save();
    req.flash('basarili', t.set_tr_saved);
    res.redirect('/settings/team-roles');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/team-roles/' + req.params.id + '/edit'); }
});
router.post('/team-roles/:id/toggle', async (req, res) => {
  const x = require('mongoose').isValidObjectId(req.params.id) ? await EkipGorevi.findById(req.params.id) : null;
  if (x) { x.aktif = !x.aktif; await x.save(); req.flash('basarili', res.locals.t.set_toggled(x.ad, x.aktif)); }
  res.redirect('/settings/team-roles');
});

// ─── KKD kalemleri ────────────────────────────────────────────────────────────
const bedenSatiri = s => KkdKalemi.bedenListesi(s).join(', ');

router.get('/kkd', async (req, res) => {
  const liste = await KkdKalemi.find().sort({ sira: 1, ad: 1 }).lean();
  // zimmetli adet: iade edilmemiş, aktif kayıtların toplamı; stok: aktif girişlerin toplamı
  const [zt, st] = await Promise.all([
    KkdZimmet.aggregate([{ $match: { aktif: true, iadeTarihi: null } }, { $group: { _id: '$kalem', adet: { $sum: '$adet' } } }]),
    KkdStok.find({ aktif: true }).select('kalem marka model miktar').lean(),
  ]);
  const zm = new Map(zt.map(x => [String(x._id), x.adet]));
  const sm = new Map();
  st.forEach(x => { const k = String(x.kalem); if (!sm.has(k)) sm.set(k, { toplam: 0, adet: 0, markalar: [] }); const o = sm.get(k); o.toplam += x.miktar; o.adet++; const m = [x.marka, x.model].filter(Boolean).join(' '); if (m && !o.markalar.includes(m)) o.markalar.push(m); });
  liste.forEach(x => { const o = sm.get(String(x._id)); x.zimmetli = zm.get(String(x._id)) || 0; x.miktar = o ? o.toplam : null; x.girisSayisi = o ? o.adet : 0; x.markalar = o ? o.markalar : []; });
  res.render('settings/kkd-items', { baslik: res.locals.t.set_kkd_items, liste });
});
router.get('/kkd/new', (req, res) => res.render('settings/kkd-item-form', { baslik: res.locals.t.set_kkd_new, x: null }));
router.post('/kkd', async (req, res) => {
  const t = res.locals.t;
  try {
    const ad = String(req.body.ad || '').trim();
    if (!ad) throw new Error(t.set_kkd_err_name);
    if (await KkdKalemi.exists({ ad })) throw new Error(t.set_kkd_err_dup);
    await KkdKalemi.create({ ad, bedenler: bedenSatiri(req.body.bedenler), sira: Number(req.body.sira) || 100 });
    req.flash('basarili', t.set_kkd_saved);
    res.redirect('/settings/kkd');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/kkd/new'); }
});
router.get('/kkd/:id/edit', async (req, res) => {
  const x = await KkdKalemi.findById(req.params.id).lean();
  if (!x) return res.redirect('/settings/kkd');
  res.render('settings/kkd-item-form', { baslik: res.locals.t.set_kkd_edit, x });
});
router.put('/kkd/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const x = await KkdKalemi.findById(req.params.id);
    if (!x) return res.redirect('/settings/kkd');
    const ad = String(req.body.ad || '').trim();
    if (!ad) throw new Error(t.set_kkd_err_name);
    if (await KkdKalemi.exists({ ad, _id: { $ne: x._id } })) throw new Error(t.set_kkd_err_dup);
    Object.assign(x, { ad, bedenler: bedenSatiri(req.body.bedenler), sira: Number(req.body.sira) || 100 });
    await x.save();
    req.flash('basarili', t.set_kkd_saved);
    res.redirect('/settings/kkd');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/kkd/' + req.params.id + '/edit'); }
});
router.post('/kkd/:id/toggle', async (req, res) => {
  const x = await KkdKalemi.findById(req.params.id);
  if (x) { x.aktif = !x.aktif; await x.save(); req.flash('basarili', res.locals.t.set_toggled(x.ad, x.aktif)); }
  res.redirect('/settings/kkd');
});

// KKD stok girişleri (alım kayıtları): düzenlenmez, yeni alım yeni kayıt; hatalı kayıt pasife alınır
async function kkdKalemBul(req, res) {
  const x = require('mongoose').isValidObjectId(req.params.id) ? await KkdKalemi.findById(req.params.id).lean() : null;
  if (!x) res.redirect('/settings/kkd');
  return x;
}
router.get('/kkd/:id/stock', async (req, res) => {
  const x = await kkdKalemBul(req, res); if (!x) return;
  const [girisler, zimmetler] = await Promise.all([
    KkdStok.find({ kalem: x._id }).sort({ tarih: -1, createdAt: -1 }).lean(),
    KkdZimmet.find({ kalem: x._id, aktif: true }).populate('personel', 'ad soyad').lean(),
  ]);
  // her girişten çıkan (iade edilmemiş) adet; girişe bağlı olmayan çıkışlar yalnız toplama girer
  const cikan = new Map();
  zimmetler.filter(z => !z.iadeTarihi && z.stok).forEach(z => cikan.set(String(z.stok), (cikan.get(String(z.stok)) || 0) + (z.adet || 1)));
  girisler.forEach(g => { g.cikan = cikan.get(String(g._id)) || 0; });
  const girisToplam = girisler.filter(g => g.aktif).reduce((s, g) => s + g.miktar, 0);
  const cikisToplam = zimmetler.filter(z => !z.iadeTarihi).reduce((s, z) => s + (z.adet || 1), 0);
  // hareketler: giriş (alım), çıkış (zimmet), iade
  const hareketler = [];
  girisler.forEach(g => hareketler.push({ tur: 'giris', tarih: g.tarih || g.createdAt, adet: g.miktar, ayrinti: [g.marka, g.model, g.renk].filter(Boolean).join(' / '), kim: g.faturaNo ? `${res.locals.t.set_kkd_stock_invoice}: ${g.faturaNo}` : '', pasif: !g.aktif }));
  zimmetler.forEach(z => {
    const ad = z.personel ? `${z.personel.ad} ${z.personel.soyad}` : '—', ayr = [z.beden, z.marka, z.model, z.renk].filter(Boolean).join(' / ');
    hareketler.push({ tur: 'cikis', tarih: z.teslimTarihi, adet: z.adet || 1, ayrinti: ayr, kim: ad, kisiId: z.personel && z.personel._id });
    if (z.iadeTarihi) hareketler.push({ tur: 'iade', tarih: z.iadeTarihi, adet: z.adet || 1, ayrinti: ayr, kim: ad, kisiId: z.personel && z.personel._id });
  });
  hareketler.sort((a, b) => new Date(b.tarih || 0) - new Date(a.tarih || 0));
  res.render('settings/kkd-stock', { baslik: res.locals.t.set_kkd_stock_title(x.ad), x, girisler, hareketler, girisToplam, cikisToplam });
});
router.post('/kkd/:id/stock', async (req, res) => {
  const t = res.locals.t;
  try {
    const x = await kkdKalemBul(req, res); if (!x) return;
    const miktar = Number(String(req.body.miktar || '').trim());
    if (!Number.isInteger(miktar) || miktar < 1 || miktar > 1000000) throw new Error(t.set_kkd_err_qty);
    const tarih = tarihOku(req.body.tarih);
    if (tarih === undefined) throw new Error(t.pdoc_err_date(req.body.tarih));
    await KkdStok.create({ kalem: x._id, miktar, tarih, marka: String(req.body.marka || '').trim().slice(0, 100), model: String(req.body.model || '').trim().slice(0, 100), renk: String(req.body.renk || '').trim().slice(0, 100), faturaNo: String(req.body.faturaNo || '').trim().slice(0, 80), not: String(req.body.not || '').trim().slice(0, 500) });
    req.flash('basarili', t.set_kkd_stock_saved);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect('/settings/kkd/' + req.params.id + '/stock');
});
router.post('/kkd/:id/stock/:sid/toggle', async (req, res) => {
  const x = await kkdKalemBul(req, res); if (!x) return;
  const g = require('mongoose').isValidObjectId(req.params.sid) ? await KkdStok.findOne({ _id: req.params.sid, kalem: x._id }) : null;
  if (g) { g.aktif = !g.aktif; await g.save(); req.flash('basarili', g.aktif ? res.locals.t.set_kkd_stock_restored : res.locals.t.set_kkd_stock_removed); }
  res.redirect('/settings/kkd/' + x._id + '/stock');
});

// ─── Personel ayarları ────────────────────────────────────────────────────────
router.get('/personnel', async (req, res) => {
  const V = Ayar.VARSAYILAN;
  res.render('settings/personnel', { baslik: res.locals.t.set_pers_title, maxMb: await Ayar.al('belgeMaxMb', V.belgeMaxMb), uyariGun: await Ayar.al('belgeUyariGun', V.belgeUyariGun), S: Ayar.SINIR });
});
router.put('/personnel', async (req, res) => {
  const t = res.locals.t, S = Ayar.SINIR;
  try {
    const mb = Number(String(req.body.belgeMaxMb || '').replace(',', '.')), gun = parseInt(req.body.belgeUyariGun, 10);
    if (!(mb >= S.belgeMaxMb[0] && mb <= S.belgeMaxMb[1])) throw new Error(t.set_gen_err_range(t.set_gen_max_mb, S.belgeMaxMb[0], S.belgeMaxMb[1]));
    if (!(gun >= S.belgeUyariGun[0] && gun <= S.belgeUyariGun[1])) throw new Error(t.set_gen_err_range(t.set_gen_warn_days, S.belgeUyariGun[0], S.belgeUyariGun[1]));
    await Ayar.yaz('belgeMaxMb', mb);
    await Ayar.yaz('belgeUyariGun', gun);
    req.flash('basarili', t.set_pers_saved);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect('/settings/personnel');
});

// ─── Akreditasyon ayarları (mevzuat varsayılanlı süreler) ─────────────────────
const AKR_ANAHTARLAR = ['akrYil', 'akrYilUzatma', 'akrUyariGun', 'akrGiderGun', 'akrAskiGun', 'akrBildirimGun'];
router.get('/accreditation', async (req, res) => {
  const V = Ayar.VARSAYILAN, deger = {};
  for (const k of AKR_ANAHTARLAR) deger[k] = await Ayar.al(k, V[k]);
  res.render('settings/accreditation', { baslik: res.locals.t.set_akr_title, anahtarlar: AKR_ANAHTARLAR, deger, V, S: Ayar.SINIR });
});
router.put('/accreditation', async (req, res) => {
  const t = res.locals.t, S = Ayar.SINIR;
  try {
    const yeni = {};
    for (const k of AKR_ANAHTARLAR) {
      const n = parseInt(req.body[k], 10);
      if (!(n >= S[k][0] && n <= S[k][1])) throw new Error(t.set_gen_err_range(t.set_akr_fields[k][0], S[k][0], S[k][1]));
      yeni[k] = n;
    }
    for (const k of AKR_ANAHTARLAR) await Ayar.yaz(k, yeni[k]);
    req.flash('basarili', t.set_akr_saved);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect('/settings/accreditation');
});

// ── Harekât üssü talimatları: sistem varsayılanı (ekipler kendi sayfasında değiştirebilir) ──
const TalimatU = require('../utils/talimat');
const TalimatTanimlari = require('../utils/formlar/tanim').LISTE.filter(f => f.talimat);
router.get('/talimat', async (req, res) => {
  try {
    const liste = [];
    for (const f of TalimatTanimlari) { const c = await TalimatU.cozumle(f, null); liste.push({ kod: f.kod, baslik: res.locals.t.opf[f.kod].ad, maddeler: c.maddeler, kaynak: c.kaynak }); }
    res.render('teams/talimat', { baslik: res.locals.t.tal_title, tabanUrl: '/settings/talimat', geriUrl: '/settings', kapsamAd: res.locals.t.tal_system, ekipMi: false, liste, duzenle: true });
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings'); }
});
router.post('/talimat/:kod', async (req, res) => {
  try {
    if (!TalimatTanimlari.some(f => f.kod === req.params.kod)) return res.redirect('/settings/talimat');
    if (req.body.islem === 'sifirla') await TalimatU.varsayilanaDon(req.params.kod, null);
    else await TalimatU.kaydet(req.params.kod, null, TalimatU.satirlardan(req.body.maddeler), req.session.user && req.session.user.ad);
    req.flash('basari', res.locals.t.tal_saved); res.redirect(`/settings/talimat#${req.params.kod}`);
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/talimat'); }
});

module.exports = router;
