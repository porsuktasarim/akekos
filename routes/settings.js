const express = require('express');
const router = express.Router();
const BirimTuru = require('../models/BirimTuru');
const Org = require('../models/Organization');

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

module.exports = router;
