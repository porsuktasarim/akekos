const express = require('express');
const router  = express.Router();
const Org     = require('../models/Organization');
const multer  = require('multer');
const LOGO    = require('../utils/logo');
const uploadLogo = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

const KADEME_LIST   = () => Org.KADEME;
const KADEME_ETIKET = () => Org.KADEME_ETIKET;
const IL_KODLARI    = () => Org.IL_KODLARI;

// ---------- Ağaç yardımcısı ----------
async function buildTree() {
  const all  = await Org.find().sort({ kademe: 1, ad: 1 }).lean();
  const turAd = new Map((await BirimTuru.find().select('ad').lean()).map(x => [String(x._id), x.ad]));
  all.forEach(o => { o.turAd = turAd.get(String(o.birimTuru)) || ''; });
  const map  = {};
  all.forEach(o => { o.children = []; map[o._id.toString()] = o; });
  const roots = [];
  all.forEach(o => {
    if (o.ust) {
      const parent = map[o.ust.toString()];
      if (parent) parent.children.push(o);
    } else {
      roots.push(o);
    }
  });
  return roots;
}

// ---------- Liste / Ağaç ----------
router.get('/', async (req, res) => {
  const t = res.locals.t;
  try {
    const tree = await buildTree();
    res.render('organization/list', {
      baslik:        t.org_title,
      tree,
      KADEME_ETIKET: KADEME_ETIKET(),
    });
  } catch (err) {
    req.flash('hata', t.org_flash_list_err + err.message);
    res.redirect('/');
  }
});

// ---------- Birim türü yardımcıları ----------
const BirimTuru = require('../models/BirimTuru');
const RK = require('../utils/renk');
async function turListesi() { return BirimTuru.find({ aktif: true }).sort({ sira: 1, ad: 1 }).lean(); }
async function turParents(turId, haric) {
  const tur = await BirimTuru.findById(turId).lean();
  if (!tur || tur.rol === 'bakanlik') return [];
  const filtre = { aktif: true };
  if (tur.ust && tur.ust.length) filtre.birimTuru = { $in: tur.ust };
  if (haric) filtre._id = { $ne: haric };
  const list = await Org.find(filtre).sort({ ad: 1 }).select('ad merkezIl slug birimTuru').lean();
  const turler = await BirimTuru.find().select('rol').lean();
  const rolMap = new Map(turler.map(x => [String(x._id), x.rol]));
  return list.map(o => ({ ...o, turRol: rolMap.get(String(o.birimTuru)) || '' }));
}

// ---------- Yeni kayıt formu ----------
router.get('/new', async (req, res) => {
  const t = res.locals.t;
  try {
    const selectedParent = req.query.parent || null;
    const turler = await turListesi();
    let selectedTur = req.query.tur || null;
    let parents = [];
    let uygunTurler = turler;
    if (selectedParent) {
      const p = await Org.findById(selectedParent).select('birimTuru').lean();
      uygunTurler = turler.filter(x => p && p.birimTuru && (x.ust || []).some(id => String(id) === String(p.birimTuru)));
      if (!uygunTurler.length) { req.flash('hata', t.org_flash_no_sub_possible); return res.redirect('/organization/' + selectedParent); }
      if (!selectedTur && uygunTurler.length === 1) selectedTur = String(uygunTurler[0]._id);
    }
    if (selectedTur) parents = await turParents(selectedTur);
    res.render('organization/form', {
      baslik: t.org_new, org: null, parents, selectedParent, selectedTur,
      turler: uygunTurler, KADEME_ETIKET: KADEME_ETIKET(), IL_KODLARI: IL_KODLARI(),
    });
  } catch (err) {
    req.flash('hata', err.message);
    res.redirect('/organization');
  }
});

// ---------- Kaydet ----------
router.post('/', async (req, res) => {
  const t = res.locals.t;
  try {
    const { ad, kisaAd, antetAdi, birimTuru, ust, merkezIl, adres, telefon, email, aciklama, renk, renkOtomatik } = req.body;
    const tur = await BirimTuru.findById(birimTuru).lean();
    if (!tur) { req.flash('hata', t.org_flash_no_type); return res.redirect('/organization/new'); }
    if (tur.rol !== 'bakanlik' && !ust) {
      req.flash('hata', t.org_flash_no_parent);
      return res.redirect('/organization/new');
    }

    const org = new Org({
      ad:        ad.trim(),
      kisaAd:    (kisaAd || '').trim() || undefined,
      antetAdi:  (antetAdi || '').trim() || undefined,
      birimTuru: tur._id,
      ust:       tur.rol === 'bakanlik' ? null : ust,
      merkezIl:  merkezIl || undefined,
      adres, telefon, email, aciklama,
      renk:      renkOtomatik ? undefined : RK.temizle(renk),
    });

    await org.save();
    req.flash('basarili', t.org_flash_created(org.ad, org.slug));
    res.redirect('/organization');
  } catch (err) {
    req.flash('hata', t.org_flash_save_err + err.message);
    res.redirect('/organization/new');
  }
});

// ---------- Detay ----------
// Logo: görüntüle (kimlik doğrulamalı), yükle, kaldır
router.get('/:id/logo', async (req, res) => {
  try {
    const o = await Org.findById(req.params.id).select('logo').lean();
    if (!o || !o.logo || !o.logo.yol) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=3600');
    res.type('png').sendFile(LOGO.absPath(o.logo.yol));
  } catch (e) { res.status(404).end(); }
});

router.post('/:id/logo', uploadLogo.single('logo'), async (req, res) => {
  const t = res.locals.t, geri = `/organization/${req.params.id}`;
  try {
    const o = await Org.findById(req.params.id);
    if (!o) { req.flash('hata', t.org_flash_not_found); return res.redirect('/organization'); }
    if (!req.file) { req.flash('hata', t.logo_flash_no_file); return res.redirect(geri); }
    let ad;
    try {
      const m = await require('sharp')(req.file.buffer).metadata();
      if ((m.width || 0) < 354) req.flash('hata', t.logo_flash_small);
      ad = await LOGO.saveLogo(o._id, req.file.buffer);
    }
    catch (e) { req.flash('hata', t.logo_flash_bad_image); return res.redirect(geri); }
    const eski = o.logo && o.logo.yol;
    o.logo = { yol: ad, tarih: new Date() };
    await o.save();
    await LOGO.removeFile(eski);
    req.flash('basarili', t.logo_flash_saved);
  } catch (e) { req.flash('hata', t.logo_flash_err + e.message); }
  res.redirect(geri);
});

router.post('/:id/logo/remove', async (req, res) => {
  const t = res.locals.t, geri = `/organization/${req.params.id}`;
  try {
    const o = await Org.findById(req.params.id);
    if (!o) { req.flash('hata', t.org_flash_not_found); return res.redirect('/organization'); }
    const eski = o.logo && o.logo.yol;
    o.logo = { yol: '' };
    await o.save();
    await LOGO.removeFile(eski);
    req.flash('basarili', t.logo_flash_removed);
  } catch (e) { req.flash('hata', t.logo_flash_err + e.message); }
  res.redirect(geri);
});

router.get('/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const org = await Org.findById(req.params.id).populate('ust').lean();
    if (!org) { req.flash('hata', t.org_flash_not_found); return res.redirect('/organization'); }

    const children = await Org.find({ ust: org._id }).sort({ kademe: 1, ad: 1 }).lean();

    res.render('organization/detail', {
      baslik:        org.ad,
      org,
      children,
      turAd:         org.birimTuru ? ((await BirimTuru.findById(org.birimTuru).select('ad').lean()) || {}).ad : '',
      KADEME_ETIKET: KADEME_ETIKET(),
    });
  } catch (err) {
    req.flash('hata', err.message);
    res.redirect('/organization');
  }
});

// ---------- Düzenleme formu ----------
router.get('/:id/edit', async (req, res) => {
  const t = res.locals.t;
  try {
    const org = await Org.findById(req.params.id).lean();
    if (!org) { req.flash('hata', t.org_flash_not_found); return res.redirect('/organization'); }

    const turler = await turListesi();
    const parents = org.birimTuru ? await turParents(org.birimTuru, org._id) : [];

    res.render('organization/form', {
      baslik:         t.org_edit_prefix + org.ad,
      org, parents, turler,
      selectedParent: org.ust ? org.ust.toString() : null,
      selectedTur:    org.birimTuru ? String(org.birimTuru) : null,
      KADEME_ETIKET:  KADEME_ETIKET(),
      IL_KODLARI:     IL_KODLARI(),
    });
  } catch (err) {
    req.flash('hata', err.message);
    res.redirect('/organization');
  }
});

// ---------- Güncelle ----------
router.put('/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const { ad, kisaAd, antetAdi, birimTuru, ust, merkezIl, adres, telefon, email, aciklama, renk, renkOtomatik } = req.body;

    const org = await Org.findById(req.params.id);
    if (!org) { req.flash('hata', t.org_flash_not_found); return res.redirect('/organization'); }

    org.ad       = ad.trim();
    org.kisaAd   = (kisaAd || '').trim() || undefined;
    org.antetAdi = (antetAdi || '').trim() || undefined;
    if (birimTuru) org.birimTuru = birimTuru;
    org.ust      = ust || null;
    org.merkezIl = merkezIl || undefined;
    org.adres    = adres;
    org.telefon  = telefon;
    org.email    = email;
    org.aciklama = aciklama;
    org.renk     = renkOtomatik ? undefined : RK.temizle(renk);

    await org.save();
    req.flash('basarili', t.org_flash_updated(org.ad));
    res.redirect('/organization/' + org._id);
  } catch (err) {
    req.flash('hata', t.org_flash_update_err + err.message);
    res.redirect('/organization/' + req.params.id + '/edit');
  }
});

// ---------- Aktif / Pasif (cascade) ----------
router.post('/:id/toggle', async (req, res) => {
  const t = res.locals.t;
  try {
    const org = await Org.findById(req.params.id);
    if (!org) { req.flash('hata', t.org_flash_not_found); return res.redirect('/organization'); }

    const newStatus = !org.aktif;
    org.aktif = newStatus;
    await org.save();

    if (!newStatus) {
      await cascadeDeactivate(org._id);
    }

    req.flash('basarili', newStatus ? t.org_flash_activated(org.ad) : t.org_flash_deactivated(org.ad));
    res.redirect('/organization/' + org._id);
  } catch (err) {
    req.flash('hata', err.message);
    res.redirect('/organization');
  }
});

async function cascadeDeactivate(parentId) {
  const children = await Org.find({ ust: parentId, aktif: true });
  for (const child of children) {
    child.aktif = false;
    await child.save();
    await cascadeDeactivate(child._id);
  }
}

// ---------- Sil ----------
router.delete('/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const org = await Org.findById(req.params.id);
    if (!org) { req.flash('hata', t.org_flash_not_found); return res.redirect('/organization'); }

    if (org.kademe === 'ake') {
      req.flash('hata', t.org_flash_ake_no_delete);
      return res.redirect('/organization/' + org._id);
    }

    const childCount = await Org.countDocuments({ ust: org._id });
    if (childCount > 0) {
      req.flash('hata', t.org_flash_has_children);
      return res.redirect('/organization/' + org._id);
    }

    await Org.deleteOne({ _id: org._id });
    req.flash('basarili', t.org_flash_deleted(org.ad));
    res.redirect('/organization');
  } catch (err) {
    req.flash('hata', err.message);
    res.redirect('/organization');
  }
});

// ---------- API: Kademeye göre üst listesi ----------
router.get('/api/parents/:turId', async (req, res) => {
  try {
    res.json(await turParents(req.params.turId));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
