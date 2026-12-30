'use strict';
/**
 * Depolar ve iç birimler (konum ağacı) — /depot
 *   GET  /                    depo listesi
 *   GET  /new, POST /         yeni depo
 *   GET  /:id                 depo ya da iç birim sayfası (ağaç, ekipman, taşıma geçmişi)
 *   GET  /:id/edit, PUT /:id  düzenleme
 *   POST /:id/children        iç birim ekle
 *   POST /:id/move            taşınabilir iç birimi başka konuma taşı
 *   POST /:id/empty           konumdaki (alt ağaç dahil) tüm ekipmanı boşalt
 *   POST /:id/status          pasife al / aktif yap
 */
const express      = require('express');
const router       = express.Router();
const QRCode       = require('qrcode');
const Konum        = require('../models/Konum');
const KonumHareketi = require('../models/KonumHareketi');
const Demirbase    = require('../models/Demirbase');
const Organization = require('../models/Organization');
const K            = require('../utils/konum');

const qrSvg = (text) => QRCode.toString(String(text), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
const orgSecenekleri = () => Organization.find({ kademe: { $in: ['ake', 'alt_birim'] }, aktif: true }).select('ad slug kademe').sort('ad').lean();
const IC_TIPLER = Konum.TIPLER.filter(x => x !== 'depo');
const metin = (v, n = 300) => String(v || '').trim().slice(0, n);
const aracAlanlari = (tip, b) => tip === 'arac' ? { plaka: metin(b.plaka, 20).toLocaleUpperCase('tr-TR'), marka: metin(b.marka, 100), model: metin(b.model, 100) } : { plaka: '', marka: '', model: '' };

// ── Liste ───────────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const depolar = await Konum.find({ tip: 'depo' }).populate('orgId', 'ad slug').sort('ad').lean();
    const [icSay, ekSay] = await Promise.all([
      Konum.aggregate([{ $match: { tip: { $ne: 'depo' }, aktif: true } }, { $group: { _id: '$depo', n: { $sum: 1 } } }]),
      (async () => {
        const hepsi = await Konum.find().select('depo').lean();
        const depoOf = new Map(hepsi.map(k => [String(k._id), String(k.depo || k._id)]));
        const say = await Demirbase.aggregate([{ $match: { konumId: { $ne: null } } }, { $group: { _id: '$konumId', n: { $sum: 1 } } }]);
        const r = new Map();
        say.forEach(s => { const d = depoOf.get(String(s._id)); if (d) r.set(d, (r.get(d) || 0) + s.n); });
        return r;
      })(),
    ]);
    const icMap = new Map(icSay.map(x => [String(x._id), x.n]));
    depolar.forEach(d => { d.icBirimSayisi = icMap.get(String(d._id)) || 0; d.ekipmanSayisi = ekSay.get(String(d._id)) || 0; });
    res.render('depot/list', { depolar });
  } catch (e) { req.flash('hata', res.locals.t.depot_flash_err + e.message); res.redirect('/'); }
});

// ── Yeni depo ───────────────────────────────────────────────────────────────
router.get('/new', async (req, res) => {
  res.render('depot/form', { konum: null, ust: null, orglar: await orgSecenekleri(), tipler: IC_TIPLER });
});

router.post('/', async (req, res) => {
  const t = res.locals.t;
  try {
    const ad = metin(req.body.ad, 150);
    if (!ad) { req.flash('hata', t.depot_flash_name_required); return res.redirect('/depot/new'); }
    const org = req.body.orgId ? await Organization.findById(req.body.orgId).select('slug kademe').lean() : null;
    if (!org || !['ake', 'alt_birim'].includes(org.kademe)) { req.flash('hata', t.depot_flash_org_required); return res.redirect('/depot/new'); }
    const k = new Konum({
      ad, tip: 'depo', orgId: org._id, adres: metin(req.body.adres), enlem: metin(req.body.enlem, 30), boylam: metin(req.body.boylam, 30), sorumlu: metin(req.body.sorumlu, 150), aciklama: metin(req.body.aciklama, 1000),
      nfcId: metin(req.body.nfcId, 100), rfidEpc: metin(req.body.rfidEpc, 100),
      barkod: await K.benzersizBarkod(org.slug),
    });
    k.depo = k._id;
    await k.save();
    req.flash('basarili', t.depot_flash_created(ad));
    res.redirect(`/depot/${k._id}`);
  } catch (e) { req.flash('hata', t.depot_flash_err + e.message); res.redirect('/depot'); }
});

// ── Iç birim ekle ───────────────────────────────────────────────────────────
router.post('/:id/children', async (req, res) => {
  const t = res.locals.t, geri = `/depot/${req.params.id}`;
  try {
    const ust = await Konum.findById(req.params.id).lean();
    if (!ust) { req.flash('hata', t.depot_flash_not_found); return res.redirect('/depot'); }
    const ad = metin(req.body.ad, 150);
    if (!ad) { req.flash('hata', t.depot_flash_name_required); return res.redirect(geri); }
    const tip = IC_TIPLER.includes(req.body.tip) ? req.body.tip : 'diger';
    const kok = await Konum.findById(ust.depo).populate('orgId', 'slug').lean();
    const k = await Konum.create({
      ad, tip, ust: ust._id, depo: ust.depo, tasinabilir: req.body.tasinabilir === '1',
      aciklama: metin(req.body.aciklama, 1000), ...aracAlanlari(tip, req.body), barkod: await K.benzersizBarkod(kok && kok.orgId ? kok.orgId.slug : ''),
    });
    req.flash('basarili', t.depot_flash_created(ad));
    res.redirect(`/depot/${k._id}`);
  } catch (e) { req.flash('hata', t.depot_flash_err + e.message); res.redirect(geri); }
});

// ── Taşı (taşınabilir iç birim) ─────────────────────────────────────────────
router.post('/:id/move', async (req, res) => {
  const t = res.locals.t, geri = `/depot/${req.params.id}`;
  try {
    const k = await Konum.findById(req.params.id);
    if (!k) { req.flash('hata', t.depot_flash_not_found); return res.redirect('/depot'); }
    if (k.tip === 'depo' || !k.tasinabilir) { req.flash('hata', t.depot_flash_not_movable); return res.redirect(geri); }
    const hedef = req.body.hedef ? await Konum.findById(req.body.hedef) : null;
    const altIdler = await K.altAgacIdleri(k._id);
    if (!hedef || hedef.aktif === false || altIdler.includes(String(hedef._id))) { req.flash('hata', t.depot_flash_target_bad); return res.redirect(geri); }
    const kaynak = k.ust;
    const kaynakYol = await K.yolOf(kaynak);
    k.ust = hedef._id;
    if (String(k.depo) !== String(hedef.depo)) {
      k.depo = hedef.depo;
      await Konum.updateMany({ _id: { $in: altIdler.filter(x => x !== String(k._id)) } }, { $set: { depo: hedef.depo } });
    }
    await k.save();
    await K.hareketKaydet({ tur: 'konum', konum: k._id, kaynak, hedef: hedef._id, kaynakYol,
      teslimEden: metin(req.body.teslimEden, 150), teslimAlan: metin(req.body.teslimAlan, 150), not: metin(req.body.not, 500) });
    req.flash('basarili', t.depot_flash_moved(await K.yolOf(k._id)));
  } catch (e) { req.flash('hata', t.depot_flash_err + e.message); }
  res.redirect(geri);
});

// ── Boşalt (alt ağaçtaki tüm ekipman) ───────────────────────────────────────
router.post('/:id/empty', async (req, res) => {
  const t = res.locals.t, geri = `/depot/${req.params.id}`;
  try {
    const k = await Konum.findById(req.params.id);
    if (!k) { req.flash('hata', t.depot_flash_not_found); return res.redirect('/depot'); }
    const idler = await K.altAgacIdleri(k._id);
    let hedef = null;
    if (req.body.hedef) {
      hedef = await Konum.findById(req.body.hedef);
      if (!hedef || hedef.aktif === false || idler.includes(String(hedef._id))) { req.flash('hata', t.depot_flash_target_bad); return res.redirect(geri); }
    }
    const liste = await Demirbase.find({ konumId: { $in: idler } }).select('_id konumId').lean();
    if (!liste.length) { req.flash('hata', t.depot_flash_empty_none); return res.redirect(geri); }
    const { map, yol } = await K.yolHaritasi();
    const hedefYol = hedef ? await K.yolOf(hedef._id) : t.depot_empty_unassigned;
    const ortak = { teslimEden: metin(req.body.teslimEden, 150), teslimAlan: metin(req.body.teslimAlan, 150), not: metin(req.body.not, 500) };
    await Demirbase.updateMany({ _id: { $in: liste.map(x => x._id) } }, { $set: { konumId: hedef ? hedef._id : null } });
    await KonumHareketi.insertMany(liste.map(e => ({
      tur: 'ekipman', ekipman: e._id, kaynak: e.konumId, hedef: hedef ? hedef._id : null,
      kaynakYol: map.get(String(e.konumId)) ? yol(map.get(String(e.konumId))) : '', hedefYol, ...ortak,
    })));
    req.flash('basarili', t.depot_flash_emptied(liste.length, hedefYol));
  } catch (e) { req.flash('hata', t.depot_flash_err + e.message); }
  res.redirect(geri);
});

// ── Pasife al / aktif yap ───────────────────────────────────────────────────
router.post('/:id/status', async (req, res) => {
  const t = res.locals.t, geri = `/depot/${req.params.id}`;
  try {
    const k = await Konum.findById(req.params.id);
    if (!k) { req.flash('hata', t.depot_flash_not_found); return res.redirect('/depot'); }
    if (k.aktif !== false) {
      const idler = await K.altAgacIdleri(k._id);
      const [e, c] = await Promise.all([
        Demirbase.countDocuments({ konumId: { $in: idler } }),
        Konum.countDocuments({ _id: { $in: idler.filter(x => x !== String(k._id)) }, aktif: { $ne: false } }),
      ]);
      if (e || c) { req.flash('hata', t.depot_flash_has_content(e, c)); return res.redirect(geri); }
      k.aktif = false;
    } else k.aktif = true;
    await k.save();
    req.flash('basarili', t.depot_flash_status);
  } catch (e) { req.flash('hata', t.depot_flash_err + e.message); }
  res.redirect(geri);
});

// ── Düzenle ─────────────────────────────────────────────────────────────────
router.get('/:id/edit', async (req, res) => {
  try {
    const k = await Konum.findById(req.params.id).lean();
    if (!k) { req.flash('hata', res.locals.t.depot_flash_not_found); return res.redirect('/depot'); }
    res.render('depot/form', { konum: k, ust: k.ust, orglar: await orgSecenekleri(), tipler: IC_TIPLER });
  } catch (e) { req.flash('hata', res.locals.t.depot_flash_err + e.message); res.redirect('/depot'); }
});

router.put('/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const k = await Konum.findById(req.params.id);
    if (!k) { req.flash('hata', t.depot_flash_not_found); return res.redirect('/depot'); }
    const ad = metin(req.body.ad, 150);
    if (!ad) { req.flash('hata', t.depot_flash_name_required); return res.redirect(`/depot/${k._id}/edit`); }
    k.ad = ad; k.aciklama = metin(req.body.aciklama, 1000);
    k.nfcId = metin(req.body.nfcId, 100); k.rfidEpc = metin(req.body.rfidEpc, 100);
    if (k.tip === 'depo') {
      k.adres = metin(req.body.adres); k.enlem = metin(req.body.enlem, 30); k.boylam = metin(req.body.boylam, 30); k.sorumlu = metin(req.body.sorumlu, 150);
      if (req.body.orgId && String(req.body.orgId) !== String(k.orgId)) {
        const org = await Organization.findById(req.body.orgId).select('kademe').lean();
        if (org && ['ake', 'alt_birim'].includes(org.kademe)) k.orgId = org._id;   // barkod değişmez
      }
    } else {
      if (IC_TIPLER.includes(req.body.tip)) k.tip = req.body.tip;
      k.tasinabilir = req.body.tasinabilir === '1';
      Object.assign(k, aracAlanlari(k.tip, req.body));
    }
    await k.save();
    req.flash('basarili', t.depot_flash_updated);
    res.redirect(`/depot/${k._id}`);
  } catch (e) { req.flash('hata', t.depot_flash_err + e.message); res.redirect(`/depot/${req.params.id}/edit`); }
});

// ── Sayfa (depo ya da iç birim) ─────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const k = await Konum.findById(req.params.id).populate('orgId', 'ad slug').lean();
    if (!k) { req.flash('hata', t.depot_flash_not_found); return res.redirect('/depot'); }
    const { map, yol, hepsi } = await K.yolHaritasi();
    // Ekmek kırıntısı
    const kirinti = []; let c = k, g = 0;
    while (c && g++ < 50) { kirinti.unshift({ _id: c._id, ad: c.ad }); c = c.ust ? map.get(String(c.ust)) : null; }
    // Alt ağaç (derinlik sırasıyla)
    const cocuk = new Map();
    hepsi.forEach(x => { const u = x.ust ? String(x.ust) : ''; if (!cocuk.has(u)) cocuk.set(u, []); cocuk.get(u).push(x); });
    const tamK = await Konum.find({ depo: k.depo }).select('ad tip tasinabilir aktif ust barkod').lean();
    const tamMap = new Map(tamK.map(x => [String(x._id), x]));
    const altlar = []; 
    (function yuru(id, d) {
      (cocuk.get(String(id)) || []).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')).forEach(x => { altlar.push({ ...tamMap.get(String(x._id)), derinlik: d }); yuru(x._id, d + 1); });
    })(k._id, 0);
    const idler = [String(k._id), ...altlar.map(x => String(x._id))];
    // Ekipman sayıları (konum bazında) ve durum özeti
    const say = await Demirbase.aggregate([{ $match: { konumId: { $in: idler.map(x => new (require('mongoose').Types.ObjectId)(x)) } } },
      { $group: { _id: { k: '$konumId', d: '$durum' }, n: { $sum: 1 } } }]);
    const konumSay = new Map(), durumSay = {}; let toplam = 0;
    say.forEach(s => { konumSay.set(String(s._id.k), (konumSay.get(String(s._id.k)) || 0) + s.n); durumSay[s._id.d] = (durumSay[s._id.d] || 0) + s.n; toplam += s.n; });
    altlar.forEach(a => { a.ekipmanSayisi = konumSay.get(String(a._id)) || 0; });
    const ekipmanlar = await Demirbase.find({ konumId: { $in: idler } })
      .populate({ path: 'ekipmanTipi', select: 'altKategori tipNotu' }).select('barkod marka model durum konumId ekipmanTipi').sort('barkod').limit(100).lean();
    ekipmanlar.forEach(e => { e.konumYol = yol(map.get(String(e.konumId)) || {}); });
    const hareketler = await KonumHareketi.find({ $or: [{ konum: { $in: idler } }, { kaynak: k._id }, { hedef: k._id }] })
      .populate('ekipman', 'barkod marka model').sort({ tarih: -1 }).limit(30).lean();
    const disaridaki = (await K.seciliListe()).filter(x => !idler.includes(String(x._id)));
    const hedefler = (k.tasinabilir && k.tip !== 'depo') ? disaridaki : [];
    res.render('depot/detail', {
      konum: k, yolMetni: yol(k), kirinti, altlar, ekipmanlar, toplam, durumSay, hareketler, hedefler, bosaltHedefleri: disaridaki,
      tipler: IC_TIPLER, qr: await qrSvg(k.barkod || ''), kokDepoId: k.depo,
    });
  } catch (e) { req.flash('hata', t.depot_flash_err + e.message); res.redirect('/depot'); }
});

module.exports = router;
