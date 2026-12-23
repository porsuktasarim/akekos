'use strict';
const express    = require('express');
const router     = express.Router();
const AnaKategori  = require('../models/AnaKategori');
const EkipmanTipi  = require('../models/EkipmanTipi');
const Demirbase    = require('../models/Demirbase');
const { applyKur } = require('../utils/tcmb');
const QRCode = require('qrcode');
const multer = require('multer');
const { saveImage, absPath } = require('../utils/photos');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 10 } });
const { saveDoc, docPath, MIME } = require('../utils/docs');
const uploadDoc = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 5 } });
const BELGE_TIPLERI = ['kilavuz', 'yonerge', 'kitapcik', 'diger'];
const FOTO_TIPLERI = ['genel', 'teslim_alan', 'teslim_veren', 'hasar'];
const LABEL_LIMIT = 200;
const qrSvg = (text) => QRCode.toString(String(text), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
const Organization = require('../models/Organization');
const { generateBarcode, prefixOf } = require('../utils/barcode');

// ─── Yardımcı ─────────────────────────────────────────────────────────────────

async function orgSecenekleri() {
  return Organization.find({ kademe: { $in: ['ake', 'alt_birim'] }, aktif: true })
    .select('ad slug kademe').sort('ad').lean();
}

// ══════════════════════════════════════════════════════════════════════════════
//  ANA KATEGORİ (sadece liste — seed'den gelir, CRUD yok)
// ══════════════════════════════════════════════════════════════════════════════

router.get('/categories', async (req, res) => {
  try {
    const kategoriler = await AnaKategori.find({ aktif: true }).sort('sira').lean();
    res.render('equipment/category_list', { kategoriler });
  } catch (e) {
    req.flash('hata', res.locals.t.equip_flash_list_err + e.message);
    res.redirect('/');
  }
});

// ══════════════════════════════════════════════════════════════════════════════
//  EKİPMAN TİPİ
// ══════════════════════════════════════════════════════════════════════════════

// Liste
router.get('/types', async (req, res) => {
  try {
    const { kategori, aktif } = req.query;
    const filtre = {};
    if (kategori) filtre.anaKategori = kategori;
    if (aktif === '1' || aktif === '0') filtre.aktif = aktif === '1';

    const tipler = await EkipmanTipi.find(filtre)
      .populate('anaKategori', 'ad ikon')
      .sort({ 'anaKategori': 1, altKategori: 1 })
      .lean();
    const kategoriler = await AnaKategori.find({ aktif: true }).sort('sira').lean();
    res.render('equipment/type_list', { tipler, kategoriler, filtre: req.query });
  } catch (e) {
    req.flash('hata', res.locals.t.equip_flash_list_err + e.message);
    res.redirect('/');
  }
});

// Yeni form
router.get('/types/new', async (req, res) => {
  const kategoriler = await AnaKategori.find({ aktif: true }).sort('sira').lean();
  res.render('equipment/type_form', {
    tip: null,
    kategoriler,
    seciliKategori: req.query.kategori || '',
  });
});

// Yeni kaydet
router.post('/types', async (req, res) => {
  const t = res.locals.t;
  try {
    const { anaKategori, altKategori, tipNotu, aciklama,
            slug, melAciklama, bakimPeriyodu, kalibrasyonGerekli,
            ozellikAd, ozellikBirim, ozellikTip, ozellikZorunlu } = req.body;

    const ozellikSablonu = [];
    if (ozellikAd) {
      const adlar = Array.isArray(ozellikAd) ? ozellikAd : [ozellikAd];
      adlar.forEach((ad, i) => {
        if (ad.trim()) {
          ozellikSablonu.push({
            ad: ad.trim(),
            birim: (Array.isArray(ozellikBirim) ? ozellikBirim[i] : ozellikBirim) || '',
            tip:   (Array.isArray(ozellikTip)   ? ozellikTip[i]   : ozellikTip)   || 'text',
            zorunlu: !!(Array.isArray(ozellikZorunlu) ? ozellikZorunlu[i] : ozellikZorunlu),
          });
        }
      });
    }

    await EkipmanTipi.create({
      anaKategori, altKategori: altKategori.trim(), tipNotu: (tipNotu||'').trim(),
      aciklama: aciklama||'', slug: (slug||'').trim(),
      melAciklama: melAciklama||'', ozellikSablonu,
      bakimPeriyodu: parseInt(bakimPeriyodu)||365,
      kalibrasyonGerekli: !!kalibrasyonGerekli,
    });
    req.flash('basarili', t.equip_type_flash_created(altKategori));
    res.redirect('/equipment/types');
  } catch (e) {
    req.flash('hata', t.equip_flash_save_err + e.message);
    res.redirect('/equipment/types/new');
  }
});

// Düzenleme formu
router.get('/types/:id/edit', async (req, res) => {
  try {
    const tip = await EkipmanTipi.findById(req.params.id).lean();
    if (!tip) { req.flash('hata', res.locals.t.equip_flash_not_found); return res.redirect('/equipment/types'); }
    const kategoriler = await AnaKategori.find({ aktif: true }).sort('sira').lean();
    res.render('equipment/type_form', { tip, kategoriler, seciliKategori: tip.anaKategori });
  } catch (e) {
    req.flash('hata', e.message);
    res.redirect('/equipment/types');
  }
});

// Güncelle
router.put('/types/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const { anaKategori, altKategori, tipNotu, aciklama,
            slug, melAciklama, bakimPeriyodu, kalibrasyonGerekli,
            ozellikAd, ozellikBirim, ozellikTip, ozellikZorunlu } = req.body;

    const ozellikSablonu = [];
    if (ozellikAd) {
      const adlar = Array.isArray(ozellikAd) ? ozellikAd : [ozellikAd];
      adlar.forEach((ad, i) => {
        if (ad.trim()) {
          ozellikSablonu.push({
            ad: ad.trim(),
            birim: (Array.isArray(ozellikBirim) ? ozellikBirim[i] : ozellikBirim) || '',
            tip:   (Array.isArray(ozellikTip)   ? ozellikTip[i]   : ozellikTip)   || 'text',
            zorunlu: !!(Array.isArray(ozellikZorunlu) ? ozellikZorunlu[i] : ozellikZorunlu),
          });
        }
      });
    }

    const tip = await EkipmanTipi.findByIdAndUpdate(req.params.id, {
      anaKategori, altKategori: altKategori.trim(), tipNotu: (tipNotu||'').trim(),
      aciklama: aciklama||'', slug: (slug||'').trim(),
      melAciklama: melAciklama||'', ozellikSablonu,
      bakimPeriyodu: parseInt(bakimPeriyodu)||365,
      kalibrasyonGerekli: !!kalibrasyonGerekli,
    }, { new: true });

    req.flash('basarili', t.equip_type_flash_updated(tip.altKategori));
    res.redirect('/equipment/types');
  } catch (e) {
    req.flash('hata', t.equip_flash_update_err + e.message);
    res.redirect(`/equipment/types/${req.params.id}/edit`);
  }
});

// Aktif/Pasif toggle
router.post('/types/:id/toggle', async (req, res) => {
  const tip = await EkipmanTipi.findById(req.params.id);
  if (!tip) { req.flash('hata', res.locals.t.equip_flash_not_found); return res.redirect('/equipment/types'); }
  tip.aktif = !tip.aktif;
  await tip.save();
  req.flash('basarili', tip.aktif
    ? res.locals.t.equip_type_flash_activated(tip.altKategori)
    : res.locals.t.equip_type_flash_deactivated(tip.altKategori));
  res.redirect('/equipment/types');
});

// API — tipe ait özellik şablonunu döndür (demirbaş formunda kullanılır)
router.get('/api/type/:id/schema', async (req, res) => {
  try {
    const tip = await EkipmanTipi.findById(req.params.id).select('ozellikSablonu altKategori bakimPeriyodu').lean();
    if (!tip) return res.json({ ok: false });
    res.json({ ok: true, ozellikSablonu: tip.ozellikSablonu, altKategori: tip.altKategori, bakimPeriyodu: tip.bakimPeriyodu });
  } catch { res.json({ ok: false }); }
});

// API — yeni barkod üret
router.get('/api/barcode', async (req, res) => {
  try {
    const org = req.query.org ? await Organization.findById(req.query.org).select('slug').lean() : null;
    res.json({ barkod: generateBarcode(prefixOf(org)) });
  } catch { res.json({ barkod: generateBarcode() }); }
});

// ══════════════════════════════════════════════════════════════════════════════
//  DEMİRBAŞ
// ══════════════════════════════════════════════════════════════════════════════

// Form gövdesinden fiyat ve TKYS alt belgelerini üretir
const TKYS_METIN = ['tifNo', 'sicilNo', 'teslimAlan', 'zimmetBelgeNo'];
const TKYS_TARIH = ['tifTarih', 'zimmetTarih'];

function fiyatFromBody(body) {
  const fo = body.fiyat || {};
  const fiyat = {};
  if (fo.tutar) { fiyat.tutar = parseFloat(fo.tutar); fiyat.birim = fo.birim || 'TRY'; }
  if (fo.faturaNo) fiyat.faturaNo = fo.faturaNo.trim();
  if (fo.faturaTarih) fiyat.faturaTarih = new Date(fo.faturaTarih);
  return fiyat;
}

function tkysFromBody(body) {
  const to = body.tkys || {};
  const tkys = { edinmeSekli: Demirbase.EDINME_SEKLI.includes(to.edinmeSekli) ? to.edinmeSekli : '' };
  TKYS_METIN.forEach(k => { tkys[k] = (to[k] || '').trim(); });
  TKYS_TARIH.forEach(k => { tkys[k] = to[k] ? new Date(to[k]) : null; });
  return tkys;
}

// Liste
router.get('/', async (req, res) => {
  try {
    const { org, tip, durum, tkys, sayfa = 1 } = req.query;
    const filtre = {};
    if (org)   filtre.orgId = org;
    if (tip)   filtre.ekipmanTipi = tip;
    if (durum) filtre.durum = durum;
    if (tkys === 'yok') Object.assign(filtre, Demirbase.TKYS_YOK_FILTRE);
    if (tkys === 'var') filtre['tkys.tifNo'] = { $nin: ['', null] };

    const limit = 25;
    const skip  = (parseInt(sayfa) - 1) * limit;
    const toplam = await Demirbase.countDocuments(filtre);

    const demirbaslar = await Demirbase.find(filtre)
      .populate({ path: 'ekipmanTipi', populate: { path: 'anaKategori', select: 'ad ikon' } })
      .populate('orgId', 'ad slug')
      .sort({ createdAt: -1 })
      .skip(skip).limit(limit)
      .lean();

    const orglar  = await orgSecenekleri();
    const tipler  = await EkipmanTipi.find({ aktif: true }).populate('anaKategori', 'ad').sort('altKategori').lean();

    res.render('equipment/list', {
      demirbaslar, orglar, tipler,
      filtre: req.query,
      sayfa: parseInt(sayfa), limit, toplam,
      toplamSayfa: Math.ceil(toplam / limit),
    });
  } catch (e) {
    req.flash('hata', res.locals.t.equip_flash_list_err + e.message);
    res.redirect('/');
  }
});

// Yeni form
router.get('/new', async (req, res) => {
  const kategoriler = await AnaKategori.find({ aktif: true }).sort('sira').lean();
  const tipler      = await EkipmanTipi.find({ aktif: true }).populate('anaKategori', 'ad').sort('altKategori').lean();
  const orglar      = await orgSecenekleri();
  const seciliOrgDoc = req.query.org ? orglar.find(o => String(o._id) === req.query.org) : null;
  const barkod      = generateBarcode(prefixOf(seciliOrgDoc));
  res.render('equipment/form', {
    demirbase: null, kategoriler, tipler, orglar, barkod,
    seciliTip: req.query.tip || '',
    seciliOrg: req.query.org || '',
  });
});

// Yeni kaydet
router.post('/', async (req, res) => {
  const t = res.locals.t;
  try {
    const {
      barkod, nfcId, rfidEpc, ekipmanTipi, seriNo, marka, model,
      durum, konumTip, orgId, insaragList, notlar,
      garantiBitis, satinaAlimTarihi,
      ozellikAd, ozellikDeger, ozellikBirim,
    } = req.body;

    const ozellikler = [];
    if (ozellikAd) {
      const adlar = Array.isArray(ozellikAd) ? ozellikAd : [ozellikAd];
      adlar.forEach((ad, i) => {
        ozellikler.push({
          ad,
          deger: (Array.isArray(ozellikDeger) ? ozellikDeger[i] : ozellikDeger) || '',
          birim: (Array.isArray(ozellikBirim) ? ozellikBirim[i] : ozellikBirim) || '',
        });
      });
    }

    const kur   = await applyKur(fiyatFromBody(req.body), satinaAlimTarihi ? new Date(satinaAlimTarihi) : null);
    const fiyat = kur.fiyat;
    const tkys  = tkysFromBody(req.body);

    // Barkodun ön eki kayıt anındaki birimin slug'ıdır (devirde değişmez)
    const orgDoc = await Organization.findById(orgId).select('slug').lean();
    let kod = (barkod || '').trim();
    const onEk = prefixOf(orgDoc) + '-';
    if (!kod.startsWith(onEk)) kod = generateBarcode(prefixOf(orgDoc));
    while (await Demirbase.exists({ barkod: kod })) kod = generateBarcode(prefixOf(orgDoc));

    await Demirbase.create({
      barkod: kod, nfcId: nfcId||'', rfidEpc: rfidEpc||'',
      ekipmanTipi, seriNo: seriNo||'', marka: marka||'', model: model||'',
      durum: durum||'aktif', konumTip: konumTip||'depo', orgId,
      insaragList: insaragList === '1',
      notlar: notlar||'', ozellikler,
      garantiBitis:     garantiBitis     ? new Date(garantiBitis)     : null,
      satinaAlimTarihi: satinaAlimTarihi ? new Date(satinaAlimTarihi) : null,
      fiyat, tkys,
    });

    if (kur.hata) req.flash('hata', kur.hata);
    req.flash('basarili', t.equip_flash_created(kod));
    res.redirect('/equipment');
  } catch (e) {
    req.flash('hata', t.equip_flash_save_err + e.message);
    res.redirect('/equipment/new');
  }
});

// Etiket yazdırma — liste süzgeçleriyle aynı (toplu)
router.get('/labels', async (req, res) => {
  try {
    const { org, tip, durum, tkys } = req.query;
    const filtre = {};
    if (org)   filtre.orgId = org;
    if (tip)   filtre.ekipmanTipi = tip;
    if (durum) filtre.durum = durum;
    if (tkys === 'yok') Object.assign(filtre, Demirbase.TKYS_YOK_FILTRE);
    if (tkys === 'var') filtre['tkys.tifNo'] = { $nin: ['', null] };
    const list = await Demirbase.find(filtre).populate('ekipmanTipi', 'altKategori tipNotu').sort({ createdAt: 1 }).limit(LABEL_LIMIT + 1).lean();
    const kesildi = list.length > LABEL_LIMIT;
    const items = [];
    for (const d of list.slice(0, LABEL_LIMIT)) items.push({ d, svg: await qrSvg(d.barkod) });
    res.render('equipment/labels', { items, kesildi, limit: LABEL_LIMIT, layout: false });
  } catch (e) {
    req.flash('hata', e.message); res.redirect('/equipment');
  }
});

// Etiket yazdırma — tek ekipman
router.get('/:id/label', async (req, res) => {
  try {
    const d = await Demirbase.findById(req.params.id).populate('ekipmanTipi', 'altKategori tipNotu').lean();
    if (!d) { req.flash('hata', res.locals.t.equip_flash_not_found); return res.redirect('/equipment'); }
    res.render('equipment/labels', { items: [{ d, svg: await qrSvg(d.barkod) }], kesildi: false, limit: LABEL_LIMIT });
  } catch (e) {
    req.flash('hata', e.message); res.redirect('/equipment');
  }
});

// QR (SVG) — indirilebilir
router.get('/:id/qr.svg', async (req, res) => {
  try {
    const d = await Demirbase.findById(req.params.id).select('barkod').lean();
    if (!d) return res.status(404).end();
    res.type('image/svg+xml');
    if (req.query.indir) res.attachment(d.barkod + '.svg');
    res.send(await qrSvg(d.barkod));
  } catch (e) { res.status(500).end(); }
});

// Fotoğraf dosyası (kimlik doğrulamalı)
router.get('/:id/photos/:fid/:kind(file|thumb)', async (req, res) => {
  try {
    const d = await Demirbase.findOne({ _id: req.params.id, 'fotograflar._id': req.params.fid }).select('fotograflar').lean();
    const f = d && d.fotograflar.find(x => String(x._id) === req.params.fid && x.aktif !== false);
    if (!f) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=86400');
    res.sendFile(absPath(f.yol, req.params.kind === 'thumb'));
  } catch (e) { res.status(404).end(); }
});

// Fotoğraf yükle
router.post('/:id/photos', upload.array('foto', 10), async (req, res) => {
  const t = res.locals.t;
  try {
    const files = req.files || [];
    if (!files.length) { req.flash('hata', t.equip_photo_flash_none); return res.redirect(`/equipment/${req.params.id}/edit`); }
    if (!await Demirbase.exists({ _id: req.params.id })) { req.flash('hata', t.equip_flash_not_found); return res.redirect('/equipment'); }
    const tip = FOTO_TIPLERI.includes(req.body.tip) ? req.body.tip : 'genel';
    const aciklama = (req.body.aciklama || '').trim().slice(0, 200);
    const eklenen = []; let hatali = 0;
    for (const f of files) {
      try { eklenen.push({ tip, aciklama, yol: await saveImage(req.params.id, f.buffer) }); }
      catch { hatali++; }
    }
    if (eklenen.length) await Demirbase.updateOne({ _id: req.params.id }, { $push: { fotograflar: { $each: eklenen } } });
    if (hatali) req.flash('hata', t.equip_photo_flash_bad(hatali));
    if (eklenen.length) req.flash('basarili', t.equip_photo_flash_added(eklenen.length));
  } catch (e) {
    req.flash('hata', t.equip_photo_flash_err + e.message);
  }
  res.redirect(`/equipment/${req.params.id}/edit`);
});

// Fotoğraf kaldır (pasife alma — dosya saklanır)
router.post('/:id/photos/:fid/remove', async (req, res) => {
  await Demirbase.updateOne({ _id: req.params.id }, { $set: { 'fotograflar.$[f].aktif': false } }, { arrayFilters: [{ 'f._id': req.params.fid }] });
  req.flash('basarili', res.locals.t.equip_photo_flash_removed);
  res.redirect(`/equipment/${req.params.id}/edit`);
});

// Belge dosyası (kimlik doğrulamalı): PDF/görsel tarayıcıda açılır, diğerleri indirilir
router.get('/:id/docs/:did', async (req, res) => {
  try {
    const d = await Demirbase.findOne({ _id: req.params.id, 'belgeler._id': req.params.did }).select('belgeler').lean();
    const f = d && d.belgeler.find(x => String(x._id) === req.params.did && x.aktif !== false);
    if (!f) return res.status(404).end();
    const ext = require('path').extname(f.yol).toLowerCase();
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', 'private, max-age=3600');
    if (MIME[ext] && ext !== '.txt') {
      res.type(MIME[ext]);
      res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.ad)}`);
      return res.sendFile(docPath(f.yol));
    }
    res.download(docPath(f.yol), f.ad);
  } catch (e) { res.status(404).end(); }
});

// Belge yükle
router.post('/:id/docs', uploadDoc.array('belge', 5), async (req, res) => {
  const t = res.locals.t;
  try {
    const files = req.files || [];
    if (!files.length) { req.flash('hata', t.equip_doc_flash_none); return res.redirect(`/equipment/${req.params.id}/edit`); }
    if (!await Demirbase.exists({ _id: req.params.id })) { req.flash('hata', t.equip_flash_not_found); return res.redirect('/equipment'); }
    const tip = BELGE_TIPLERI.includes(req.body.tip) ? req.body.tip : 'kilavuz';
    const eklenen = []; let hatali = 0;
    for (const f of files) {
      try { eklenen.push({ tip, ...(await saveDoc(req.params.id, f)) }); } catch { hatali++; }
    }
    if (eklenen.length) await Demirbase.updateOne({ _id: req.params.id }, { $push: { belgeler: { $each: eklenen } } });
    if (hatali) req.flash('hata', t.equip_doc_flash_bad(hatali));
    if (eklenen.length) req.flash('basarili', t.equip_doc_flash_added(eklenen.length));
  } catch (e) {
    req.flash('hata', t.equip_doc_flash_err + e.message);
  }
  res.redirect(`/equipment/${req.params.id}/edit`);
});

// Belge kaldır (pasife alma — dosya saklanır)
router.post('/:id/docs/:did/remove', async (req, res) => {
  await Demirbase.updateOne({ _id: req.params.id }, { $set: { 'belgeler.$[f].aktif': false } }, { arrayFilters: [{ 'f._id': req.params.did }] });
  req.flash('basarili', res.locals.t.equip_doc_flash_removed);
  res.redirect(`/equipment/${req.params.id}/edit`);
});

// Detay
router.get('/:id', async (req, res) => {
  try {
    const d = await Demirbase.findById(req.params.id)
      .populate({ path: 'ekipmanTipi', populate: { path: 'anaKategori', select: 'ad ikon' } })
      .populate('orgId', 'ad slug')
      .lean();
    if (!d) { req.flash('hata', res.locals.t.equip_flash_not_found); return res.redirect('/equipment'); }
    d.fotograflar = (d.fotograflar || []).filter(f => f.aktif !== false);
    d.belgeler    = (d.belgeler || []).filter(f => f.aktif !== false);
    res.render('equipment/detail', { demirbase: d, qr: await qrSvg(d.barkod) });
  } catch (e) {
    req.flash('hata', e.message);
    res.redirect('/equipment');
  }
});

// Düzenleme formu
router.get('/:id/edit', async (req, res) => {
  try {
    const d = await Demirbase.findById(req.params.id).lean();
    if (!d) { req.flash('hata', res.locals.t.equip_flash_not_found); return res.redirect('/equipment'); }
    d.fotograflar = (d.fotograflar || []).filter(f => f.aktif !== false);
    d.belgeler    = (d.belgeler || []).filter(f => f.aktif !== false);
    const kategoriler = await AnaKategori.find({ aktif: true }).sort('sira').lean();
    const tipler      = await EkipmanTipi.find({ aktif: true }).populate('anaKategori', 'ad').sort('altKategori').lean();
    const orglar      = await orgSecenekleri();
    res.render('equipment/form', { demirbase: d, kategoriler, tipler, orglar, barkod: d.barkod, seciliTip: d.ekipmanTipi, seciliOrg: d.orgId });
  } catch (e) {
    req.flash('hata', e.message);
    res.redirect('/equipment');
  }
});

// Güncelle
router.put('/:id', async (req, res) => {
  const t = res.locals.t;
  try {
    const {
      nfcId, rfidEpc, ekipmanTipi, seriNo, marka, model,
      durum, konumTip, orgId, insaragList, notlar,
      garantiBitis, satinaAlimTarihi,
      ozellikAd, ozellikDeger, ozellikBirim,
    } = req.body;

    const ozellikler = [];
    if (ozellikAd) {
      const adlar = Array.isArray(ozellikAd) ? ozellikAd : [ozellikAd];
      adlar.forEach((ad, i) => {
        ozellikler.push({
          ad,
          deger: (Array.isArray(ozellikDeger) ? ozellikDeger[i] : ozellikDeger) || '',
          birim: (Array.isArray(ozellikBirim) ? ozellikBirim[i] : ozellikBirim) || '',
        });
      });
    }

    const kur   = await applyKur(fiyatFromBody(req.body), satinaAlimTarihi ? new Date(satinaAlimTarihi) : null);
    const fiyat = kur.fiyat;
    const tkys  = tkysFromBody(req.body);

    const d = await Demirbase.findByIdAndUpdate(req.params.id, {
      nfcId: nfcId||'', rfidEpc: rfidEpc||'',
      ekipmanTipi, seriNo: seriNo||'', marka: marka||'', model: model||'',
      durum: durum||'aktif', konumTip: konumTip||'depo', orgId,
      insaragList: insaragList === '1',
      notlar: notlar||'', ozellikler,
      garantiBitis:     garantiBitis     ? new Date(garantiBitis)     : null,
      satinaAlimTarihi: satinaAlimTarihi ? new Date(satinaAlimTarihi) : null,
      fiyat, tkys,
    }, { new: true });

    if (kur.hata) req.flash('hata', kur.hata);
    req.flash('basarili', t.equip_flash_updated(d.barkod));
    res.redirect(`/equipment/${req.params.id}`);
  } catch (e) {
    req.flash('hata', t.equip_flash_update_err + e.message);
    res.redirect(`/equipment/${req.params.id}/edit`);
  }
});

// Fiyatı olup TCMB karşılıkları hesaplanmamış kayıtları toplu hesapla
router.post('/recalc-kur', async (req, res) => {
  const t = res.locals.t;
  let ok = 0, fail = 0, ilkHata = '';
  try {
    const list = await Demirbase.find({ 'fiyat.tutar': { $ne: null }, $or: [{ 'fiyat.tutarTL': null }, { 'fiyat.tutarTL': { $exists: false } }] });
    for (const d of list) {
      const kur = await applyKur(d.fiyat, d.satinaAlimTarihi);
      if (kur.hata) { fail++; if (!ilkHata) ilkHata = kur.hata; continue; }
      d.set('fiyat', kur.fiyat); await d.save(); ok++;
    }
    req.flash(fail ? 'hata' : 'basarili', t.kur_recalc_done(ok, fail) + (ilkHata ? t.kur_recalc_fail_first(ilkHata) : ''));
  } catch (e) {
    req.flash('hata', e.message);
  }
  res.redirect('/equipment');
});

// Durum değiştir (AJAX veya form POST)
router.post('/:id/status', async (req, res) => {
  const t = res.locals.t;
  const { durum } = req.body;
  const izin = ['aktif', 'bakimda', 'hurda', 'kayip', 'gorevde'];
  if (!izin.includes(durum)) { req.flash('hata', res.locals.t.equip_flash_invalid_status); return res.redirect('/equipment'); }
  await Demirbase.findByIdAndUpdate(req.params.id, { durum });
  req.flash('basarili', t.equip_flash_status_updated);
  res.redirect(`/equipment/${req.params.id}`);
});

module.exports = router;
