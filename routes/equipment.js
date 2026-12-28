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
const BakimKaydi = require('../models/BakimKaydi');
const Konum = require('../models/Konum');
const KonumHareketi = require('../models/KonumHareketi');
const KONUM = require('../utils/konum');
const SR = require('../utils/siralama');
const { saveDoc, docPath, MIME } = require('../utils/docs');
const uploadDoc = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 5 } });
// Ana görsel: seçilmişse ve aktifse o, değilse ilk aktif fotoğraf. Aktif fotoğrafları ana görsel başta olacak biçimde döndürür.
function anaFotoAyarla(d) {
  const liste = (d.fotograflar || []).filter(f => f.aktif !== false);
  const ana = liste.find(f => d.anaFoto && String(f._id) === String(d.anaFoto)) || liste[0] || null;
  d.fotograflar = ana ? [ana, ...liste.filter(f => f !== ana)] : [];
  d.anaFotoId = ana ? String(ana._id) : '';
  return d;
}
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
    const { org, tip, durum, tkys, bakim, konum, garanti, sayfa = 1 } = req.query;
    const filtre = {};
    if (org)   filtre.orgId = org;
    if (tip)   filtre.ekipmanTipi = tip;
    if (durum) filtre.durum = durum;
    if (tkys === 'yok') Object.assign(filtre, Demirbase.TKYS_YOK_FILTRE);
    if (konum) filtre.konumId = { $in: await KONUM.altAgacIdleri(konum) };
    if (bakim === 'gecikmis')  filtre.sonraBakimTarihi = { $lt: new Date() };
    if (bakim === 'yaklasan')  filtre.sonraBakimTarihi = { $gte: new Date(), $lte: new Date(Date.now() + 30 * 86400000) };
    if (tkys === 'var') filtre['tkys.tifNo'] = { $nin: ['', null] };
    { const gf = GARANTI.garantiFiltre(garanti); if (gf) Object.assign(filtre, gf); }

    const limit = 25;
    const skip  = ((parseInt(sayfa) || 1) - 1) * limit;
    const toplam = await Demirbase.countDocuments(filtre);

    const t = res.locals.t;
    const SIRA = {   // sütun → sıralama değeri (başlığa tıklanınca tüm kayıtlar üzerinden, sunucuda)
      barkod: d => d.barkod,
      kategori: d => d.ekipmanTipi && d.ekipmanTipi.anaKategori && d.ekipmanTipi.anaKategori.ad,
      tip: d => d.ekipmanTipi && `${d.ekipmanTipi.altKategori || ''} ${d.ekipmanTipi.tipNotu || ''}`.trim(),
      marka: d => [d.marka, d.model].filter(Boolean).join(' '),
      durum: d => t['equip_status_' + d.durum] || d.durum,
      org: d => d.orgId && d.orgId.ad,
      tkys: d => d.tkys && d.tkys.tifNo && String(d.tkys.tifNo).trim(),
    };
    const sr = SR.oku(req.query, SIRA);
    SR.goruntuye(res, sr);
    const tamPopulate = q => q.populate({ path: 'ekipmanTipi', populate: { path: 'anaKategori', select: 'ad ikon' } }).populate('orgId', 'ad slug');
    let demirbaslar;
    if (!sr) {
      demirbaslar = await tamPopulate(Demirbase.find(filtre)).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    } else {
      const hafif = await Demirbase.find(filtre).select('barkod ekipmanTipi marka model durum orgId tkys.tifNo')
        .populate({ path: 'ekipmanTipi', select: 'altKategori tipNotu anaKategori', populate: { path: 'anaKategori', select: 'ad' } })
        .populate('orgId', 'ad').sort({ createdAt: -1 }).lean();
      const { idler } = SR.sayfaIdleri(hafif, SIRA[sr.alan], sr, parseInt(sayfa) || 1, limit);
      demirbaslar = SR.idSirasinaDiz(await tamPopulate(Demirbase.find({ _id: { $in: idler } })).lean(), idler);
    }

    demirbaslar.forEach(d => { anaFotoAyarla(d); d.fotograflar = d.fotograflar.slice(0, 1); });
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
  res.render('equipment/form', { konumlar: await KONUM.seciliListe(),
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
      durum, konumId, orgId, insaragList, notlar,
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

    const yeniKonum = konumId ? await Konum.findOne({ _id: konumId, aktif: { $ne: false } }).select('_id').lean() : null;
    const kayit = await Demirbase.create({
      barkod: kod, nfcId: nfcId||'', rfidEpc: rfidEpc||'',
      ekipmanTipi, seriNo: seriNo||'', marka: marka||'', model: model||'',
      durum: durum||'aktif', konumId: yeniKonum ? yeniKonum._id : null, orgId,
      insaragList: insaragList === '1',
      notlar: notlar||'', ozellikler,
      garantiBitis:     garantiBitis     ? new Date(garantiBitis)     : null,
      satinaAlimTarihi: satinaAlimTarihi ? new Date(satinaAlimTarihi) : null,
      fiyat, tkys,
    });
    if (yeniKonum) await KONUM.hareketKaydet({ tur: 'ekipman', ekipman: kayit._id, kaynak: null, hedef: yeniKonum._id });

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

// A4 künye — tek sayfa yazdırılabilir özet (ana görsel + bilgiler; diğer dosyalar "Ekler" listesinde)
router.get('/:id/kunye', async (req, res) => {
  try {
    const d = await Demirbase.findById(req.params.id)
      .populate({ path: 'ekipmanTipi', populate: { path: 'anaKategori', select: 'ad' } })
      .populate('orgId', 'ad slug').lean();
    if (!d) { req.flash('hata', res.locals.t.equip_flash_not_found); return res.redirect('/equipment'); }
    anaFotoAyarla(d);
    d.belgeler = (d.belgeler || []).filter(f => f.aktif !== false);
    const logolar = await LOGO.cikti('kunye', d.orgId && d.orgId._id);
    // Üst başlık: il müdürlüğü (varsa) + birim tam adı
    let ilAd = '', birimAd = '';
    if (d.orgId) {
      const Org = require('../models/Organization');
      const hepsi = await Org.find().select('ad antetAdi kademe birimTuru ust').lean();
      const map = new Map(hepsi.map(o => [String(o._id), o]));
      const turMap = new Map((await require('../models/BirimTuru').find().select('sonek').lean()).map(x => [String(x._id), x]));
      // AKE (kendisi ya da üstü) ve onun bağlı olduğu ilk üst birim (il / bölge / enstitü)
      let a = map.get(String(d.orgId._id)), h = 0;
      while (a && a.kademe !== 'ake' && h++ < 20) a = a.ust ? map.get(String(a.ust)) : null;
      birimAd = a ? Org.resmiAd(a, turMap) : d.orgId.ad;
      let c = a ? (a.ust ? map.get(String(a.ust)) : null) : null;
      if (c && c.kademe !== 'bakanlik') ilAd = Org.resmiAd(c, turMap);
      const tr = x => String(x || '').toLocaleLowerCase('tr-TR');
      if (ilAd && tr(birimAd).startsWith(tr(ilAd))) ilAd = '';
    }
    res.render('equipment/kunye', {
      logolar, ilAd, birimAd, demirbase: d, qr: await qrSvg(d.barkod), garantiDurum: GARANTI.garantiDurum,
      konumYol: d.konumId ? await KONUM.yolOf(d.konumId) : '',
    });
  } catch (e) { req.flash('hata', e.message); res.redirect('/equipment'); }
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
      try { eklenen.push({ _id: new (require('mongoose').Types.ObjectId)(), tip, aciklama, yol: await saveImage(req.params.id, f.buffer) }); }
      catch { hatali++; }
    }
    if (eklenen.length) {
      await Demirbase.updateOne({ _id: req.params.id }, { $push: { fotograflar: { $each: eklenen } } });
      await Demirbase.updateOne({ _id: req.params.id, anaFoto: null }, { $set: { anaFoto: eklenen[0]._id } });   // ilk fotoğraf ana görsel olur
    }
    if (hatali) req.flash('hata', t.equip_photo_flash_bad(hatali));
    if (eklenen.length) req.flash('basarili', t.equip_photo_flash_added(eklenen.length));
  } catch (e) {
    req.flash('hata', t.equip_photo_flash_err + e.message);
  }
  res.redirect(`/equipment/${req.params.id}/edit`);
});

// Ana görsel seç
router.post('/:id/photos/:fid/main', async (req, res) => {
  const ok = await Demirbase.exists({ _id: req.params.id, fotograflar: { $elemMatch: { _id: req.params.fid, aktif: { $ne: false } } } });
  if (ok) {
    await Demirbase.updateOne({ _id: req.params.id }, { $set: { anaFoto: req.params.fid } });
    req.flash('basarili', res.locals.t.equip_photo_flash_main);
  } else req.flash('hata', res.locals.t.equip_photo_flash_none);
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

// ── Bakım takibi ───────────────────────────────────────────────────────────
const tarihAl = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
const { bakimTarihleriniYenile } = require('../utils/bakim');
const GARANTI = require('../utils/garanti');
const LOGO = require('../utils/logo');
const Sarf = require('../models/Sarf');
const Aksesuar = require('../models/Aksesuar');
const ISTATISTIK = require('../utils/istatistik');

// Bakım aç: ekipman "Bakımda" olur
router.post('/:id/maintenance', async (req, res) => {
  const t = res.locals.t, geri = `/equipment/${req.params.id}`;
  try {
    const d = await Demirbase.findById(req.params.id);
    if (!d) { req.flash('hata', t.equip_flash_not_found); return res.redirect('/equipment'); }
    if (['hurda', 'kayip'].includes(d.durum)) { req.flash('hata', t.maint_flash_status_block(t['equip_status_' + d.durum])); return res.redirect(geri); }
    if (await BakimKaydi.exists({ demirbas: d._id, durum: 'acik', aktif: true })) { req.flash('hata', t.maint_flash_already_open); return res.redirect(geri); }
    const tur = BakimKaydi.TURLER.includes(req.body.tur) ? req.body.tur : 'periyodik';
    await BakimKaydi.create({
      demirbas: d._id, tur, durum: 'acik',
      acilisTarihi: tarihAl(req.body.acilisTarihi) || new Date(),
      yapan: (req.body.yapan || '').trim().slice(0, 150),
      not: (req.body.not || '').trim().slice(0, 1000),
      garantiKapsaminda: req.body.garantiKapsaminda === '1',
      oncekiDurum: d.durum === 'bakimda' ? 'aktif' : d.durum,
    });
    d.durum = 'bakimda';
    await d.save();
    req.flash('basarili', t.maint_flash_opened);
  } catch (e) { req.flash('hata', t.maint_flash_err + e.message); }
  res.redirect(geri);
});

// Bakım kapat: sonuç ve (varsa) rapor girilir; uygunsa ekipman önceki durumuna döner
router.post('/:id/maintenance/:mid/close', uploadDoc.single('belge'), async (req, res) => {
  const t = res.locals.t, geri = `/equipment/${req.params.id}`;
  try {
    const k = await BakimKaydi.findOne({ _id: req.params.mid, demirbas: req.params.id, durum: 'acik', aktif: true });
    if (!k) { req.flash('hata', t.maint_flash_not_found); return res.redirect(geri); }
    const sonuc = BakimKaydi.SONUCLAR.includes(req.body.sonuc) ? req.body.sonuc : 'uygun';
    const kapanis = tarihAl(req.body.kapanisTarihi) || new Date();
    if (kapanis < new Date(new Date(k.acilisTarihi).setHours(0, 0, 0, 0))) { req.flash('hata', t.maint_flash_date_order); return res.redirect(geri); }
    if (req.file) {
      try { const b = await saveDoc(req.params.id, req.file); k.belge = { ad: b.ad, yol: b.yol }; }
      catch { req.flash('hata', t.equip_doc_flash_bad(1)); return res.redirect(geri); }
    }
    k.durum = 'kapali'; k.kapanisTarihi = kapanis; k.sonuc = sonuc;
    if (req.body.yapan && req.body.yapan.trim()) k.yapan = req.body.yapan.trim().slice(0, 150);
    if (req.body.not && req.body.not.trim()) k.not = (k.not ? k.not + '\n' : '') + req.body.not.trim().slice(0, 1000);
    await k.save();
    const d = await Demirbase.findById(req.params.id);
    if (d && sonuc !== 'uygun_degil' && d.durum === 'bakimda') { d.durum = k.oncekiDurum || 'aktif'; await d.save(); }
    await bakimTarihleriniYenile(req.params.id);
    req.flash('basarili', sonuc === 'uygun_degil' ? t.maint_flash_closed_unfit : t.maint_flash_closed);
  } catch (e) { req.flash('hata', t.maint_flash_err + e.message); }
  res.redirect(geri);
});

// Yanlış açılan bakımı iptal et / kapalı kaydı kaldır (pasife alma)
router.post('/:id/maintenance/:mid/remove', async (req, res) => {
  const t = res.locals.t, geri = `/equipment/${req.params.id}`;
  try {
    const k = await BakimKaydi.findOne({ _id: req.params.mid, demirbas: req.params.id, aktif: true });
    if (!k) { req.flash('hata', t.maint_flash_not_found); return res.redirect(geri); }
    const acikti = k.durum === 'acik';
    if (acikti) k.durum = 'iptal'; else k.aktif = false;
    await k.save();
    if (acikti) {
      const d = await Demirbase.findById(req.params.id);
      if (d && d.durum === 'bakimda') { d.durum = k.oncekiDurum || 'aktif'; await d.save(); }
    }
    await bakimTarihleriniYenile(req.params.id);
    req.flash('basarili', acikti ? t.maint_flash_cancelled : t.maint_flash_removed);
  } catch (e) { req.flash('hata', t.maint_flash_err + e.message); }
  res.redirect(geri);
});

// Bakım raporu / sertifikası (kimlik doğrulamalı)
router.get('/:id/maintenance/:mid/belge', async (req, res) => {
  try {
    const k = await BakimKaydi.findOne({ _id: req.params.mid, demirbas: req.params.id, aktif: true }).select('belge').lean();
    if (!k || !k.belge || !k.belge.yol) return res.status(404).end();
    const ext = require('path').extname(k.belge.yol).toLowerCase();
    res.set('X-Content-Type-Options', 'nosniff');
    if (MIME[ext] && ext !== '.txt') {
      res.type(MIME[ext]);
      res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(k.belge.ad)}`);
      return res.sendFile(docPath(k.belge.yol));
    }
    res.download(docPath(k.belge.yol), k.belge.ad);
  } catch (e) { res.status(404).end(); }
});

// Ekipmanın konumunu değiştir (teslim eden / alan ve notla; taşıma kaydı düşer)
router.post('/:id/move', async (req, res) => {
  const t = res.locals.t, geri = `/equipment/${req.params.id}`;
  try {
    const d = await Demirbase.findById(req.params.id);
    if (!d) { req.flash('hata', t.equip_flash_not_found); return res.redirect('/equipment'); }
    const hedef = req.body.hedef ? await Konum.findOne({ _id: req.body.hedef, aktif: { $ne: false } }).select('_id').lean() : null;
    if (!hedef) { req.flash('hata', t.depot_flash_target_bad); return res.redirect(geri); }
    const kaynak = d.konumId;
    if (String(kaynak || '') !== String(hedef._id)) {
      d.konumId = hedef._id;
      await d.save();
      await KONUM.hareketKaydet({ tur: 'ekipman', ekipman: d._id, kaynak: kaynak || null, hedef: hedef._id,
        teslimEden: String(req.body.teslimEden || '').trim().slice(0, 150), teslimAlan: String(req.body.teslimAlan || '').trim().slice(0, 150), not: String(req.body.not || '').trim().slice(0, 500) });
    }
    req.flash('basarili', t.equip_flash_moved);
  } catch (e) { req.flash('hata', t.depot_flash_err + e.message); }
  res.redirect(geri);
});

// Detay
router.get('/:id', async (req, res) => {
  try {
    const d = await Demirbase.findById(req.params.id)
      .populate({ path: 'ekipmanTipi', populate: { path: 'anaKategori', select: 'ad ikon' } })
      .populate('orgId', 'ad slug')
      .lean();
    if (!d) { req.flash('hata', res.locals.t.equip_flash_not_found); return res.redirect('/equipment'); }
    anaFotoAyarla(d);
    d.belgeler    = (d.belgeler || []).filter(f => f.aktif !== false);
    const bakimlar = await BakimKaydi.find({ demirbas: d._id, aktif: true, durum: { $ne: 'iptal' } }).sort({ acilisTarihi: -1, createdAt: -1 }).lean();
    const konumYol = d.konumId ? await KONUM.yolOf(d.konumId) : '';
    const konumHareketleri = await KonumHareketi.find({ ekipman: d._id }).sort({ tarih: -1 }).limit(20).lean();
    const konumlar = await KONUM.seciliListe();
    const uyumluFiltre = { aktif: { $ne: false }, $or: [{ ekipmanTipleri: d.ekipmanTipi && d.ekipmanTipi._id }, { ekipmanlar: d._id }] };
    const [uyumluSarf, uyumluAksesuar] = await Promise.all([
      Sarf.find(uyumluFiltre).select('ad miktar olcuBirimi uyariEsigi skt tett').sort('ad').lean(),
      Aksesuar.find(uyumluFiltre).select('ad marka model durum').sort('ad').lean(),
    ]);
    res.render('equipment/detail', { uyumluSarf, uyumluAksesuar, ozet: ISTATISTIK.ekipmanOzet(d, bakimlar), garantiDurum: GARANTI.garantiDurum, konumYol, konumHareketleri, konumlar, bakimlar, demirbase: d, qr: await qrSvg(d.barkod) });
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
    anaFotoAyarla(d);
    d.belgeler    = (d.belgeler || []).filter(f => f.aktif !== false);
    const kategoriler = await AnaKategori.find({ aktif: true }).sort('sira').lean();
    const tipler      = await EkipmanTipi.find({ aktif: true }).populate('anaKategori', 'ad').sort('altKategori').lean();
    const orglar      = await orgSecenekleri();
    res.render('equipment/form', { konumlar: await KONUM.seciliListe(), demirbase: d, kategoriler, tipler, orglar, barkod: d.barkod, seciliTip: d.ekipmanTipi, seciliOrg: d.orgId });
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
      durum, konumId, orgId, insaragList, notlar,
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

    const onceki = await Demirbase.findById(req.params.id).select('konumId').lean();
    const yeniKonum = konumId ? await Konum.findOne({ _id: konumId, aktif: { $ne: false } }).select('_id').lean() : null;
    const d = await Demirbase.findByIdAndUpdate(req.params.id, {
      nfcId: nfcId||'', rfidEpc: rfidEpc||'',
      ekipmanTipi, seriNo: seriNo||'', marka: marka||'', model: model||'',
      durum: durum||'aktif', konumId: yeniKonum ? yeniKonum._id : (konumId ? (onceki && onceki.konumId) : null), orgId,
      insaragList: insaragList === '1',
      notlar: notlar||'', ozellikler,
      garantiBitis:     garantiBitis     ? new Date(garantiBitis)     : null,
      satinaAlimTarihi: satinaAlimTarihi ? new Date(satinaAlimTarihi) : null,
      fiyat, tkys,
    }, { new: true });
    const eskiId = onceki && onceki.konumId ? String(onceki.konumId) : '';
    const yeniId = d && d.konumId ? String(d.konumId) : '';
    if (eskiId !== yeniId) await KONUM.hareketKaydet({ tur: 'ekipman', ekipman: d._id, kaynak: eskiId || null, hedef: yeniId || null });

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
