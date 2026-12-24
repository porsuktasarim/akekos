const express = require('express');
const router = express.Router();
const BirimTuru = require('../models/BirimTuru');
const Org = require('../models/Organization');
const BelgeTuru = require('../models/BelgeTuru');
const HizmetAlani = require('../models/HizmetAlani');
const Ayar = require('../models/Ayar');
const KkdKalemi = require('../models/KkdKalemi');
const KkdZimmet = require('../models/KkdZimmet');

function kodUret(ad) {
  return String(ad).toLocaleLowerCase('tr-TR').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'tur';
}

router.get('/', (req, res) => res.redirect('/settings/unit-types'));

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

// ─── Hizmet alanları (akreditasyon) ───────────────────────────────────────────
const duzeyListesi = s => [...new Set(String(s || '').split(',').map(x => x.trim()).filter(Boolean))];
router.get('/service-areas', async (req, res) => {
  const liste = await HizmetAlani.find().sort({ sira: 1, ad: 1 }).lean();
  res.render('settings/service-areas', { baslik: res.locals.t.set_sa_title, liste });
});
router.get('/service-areas/new', (req, res) => res.render('settings/service-area-form', { baslik: res.locals.t.set_sa_new, x: null }));
router.post('/service-areas', async (req, res) => {
  const t = res.locals.t;
  try {
    const ad = String(req.body.ad || '').trim();
    if (!ad) throw new Error(t.set_sa_err_name);
    if (await HizmetAlani.exists({ ad })) throw new Error(t.set_sa_err_dup);
    await HizmetAlani.create({ ad, duzeyler: duzeyListesi(req.body.duzeyler), sira: Number(req.body.sira) || 100 });
    req.flash('basarili', t.set_sa_saved);
    res.redirect('/settings/service-areas');
  } catch (e) { req.flash('hata', e.message); res.redirect('/settings/service-areas/new'); }
});
router.get('/service-areas/:id/edit', async (req, res) => {
  const x = await HizmetAlani.findById(req.params.id).lean();
  if (!x) return res.redirect('/settings/service-areas');
  res.render('settings/service-area-form', { baslik: res.locals.t.set_sa_edit, x });
});
router.put('/service-areas/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const x = await HizmetAlani.findById(req.params.id);
    if (!x) return res.redirect('/settings/service-areas');
    const ad = String(req.body.ad || '').trim();
    if (!ad) throw new Error(t.set_sa_err_name);
    if (await HizmetAlani.exists({ ad, _id: { $ne: x._id } })) throw new Error(t.set_sa_err_dup);
    Object.assign(x, { ad, duzeyler: duzeyListesi(req.body.duzeyler), sira: Number(req.body.sira) || 100 });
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

// ─── KKD kalemleri ────────────────────────────────────────────────────────────
const bedenSatiri = s => KkdKalemi.bedenListesi(s).join(', ');
// marka / model / miktar (boş miktar = sayılmadı); geçersizse hata verir
function kkdAlanlar(b, t) {
  const ham = String(b.miktar === undefined ? '' : b.miktar).trim();
  let miktar = null;
  if (ham !== '') { miktar = Number(ham.replace(',', '.')); if (!Number.isInteger(miktar) || miktar < 0 || miktar > 1000000) throw new Error(t.set_kkd_err_qty); }
  return { marka: String(b.marka || '').trim().slice(0, 100), model: String(b.model || '').trim().slice(0, 100), miktar };
}
router.get('/kkd', async (req, res) => {
  const liste = await KkdKalemi.find().sort({ sira: 1, ad: 1 }).lean();
  // zimmetli adet: iade edilmemiş, aktif kayıtların adet toplamı
  const toplam = await KkdZimmet.aggregate([{ $match: { aktif: true, iadeTarihi: null } }, { $group: { _id: '$kalem', adet: { $sum: '$adet' } } }]);
  const zm = new Map(toplam.map(x => [String(x._id), x.adet]));
  liste.forEach(x => { x.zimmetli = zm.get(String(x._id)) || 0; });
  res.render('settings/kkd-items', { baslik: res.locals.t.set_kkd_items, liste });
});
router.get('/kkd/new', (req, res) => res.render('settings/kkd-item-form', { baslik: res.locals.t.set_kkd_new, x: null }));
router.post('/kkd', async (req, res) => {
  const t = res.locals.t;
  try {
    const ad = String(req.body.ad || '').trim();
    if (!ad) throw new Error(t.set_kkd_err_name);
    if (await KkdKalemi.exists({ ad })) throw new Error(t.set_kkd_err_dup);
    await KkdKalemi.create({ ad, bedenler: bedenSatiri(req.body.bedenler), sira: Number(req.body.sira) || 100, ...kkdAlanlar(req.body, t) });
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
    Object.assign(x, { ad, bedenler: bedenSatiri(req.body.bedenler), sira: Number(req.body.sira) || 100, ...kkdAlanlar(req.body, t) });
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

// ─── Genel ayarlar ────────────────────────────────────────────────────────────
router.get('/general', async (req, res) => {
  const V = Ayar.VARSAYILAN;
  res.render('settings/general', { baslik: res.locals.t.set_gen_title, maxMb: await Ayar.al('belgeMaxMb', V.belgeMaxMb), uyariGun: await Ayar.al('belgeUyariGun', V.belgeUyariGun), S: Ayar.SINIR });
});
router.put('/general', async (req, res) => {
  const t = res.locals.t, S = Ayar.SINIR;
  try {
    const mb = Number(String(req.body.belgeMaxMb || '').replace(',', '.')), gun = parseInt(req.body.belgeUyariGun, 10);
    if (!(mb >= S.belgeMaxMb[0] && mb <= S.belgeMaxMb[1])) throw new Error(t.set_gen_err_range(t.set_gen_max_mb, S.belgeMaxMb[0], S.belgeMaxMb[1]));
    if (!(gun >= S.belgeUyariGun[0] && gun <= S.belgeUyariGun[1])) throw new Error(t.set_gen_err_range(t.set_gen_warn_days, S.belgeUyariGun[0], S.belgeUyariGun[1]));
    await Ayar.yaz('belgeMaxMb', mb);
    await Ayar.yaz('belgeUyariGun', gun);
    req.flash('basarili', t.set_gen_saved);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect('/settings/general');
});

module.exports = router;
