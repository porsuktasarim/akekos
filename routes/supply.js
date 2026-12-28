'use strict';
/**
 * Sarf ve Aksesuar (aynı iskelet): /consumables ve /accessories
 *   GET /                liste       GET /new, POST /     yeni
 *   GET /:id             detay       GET /:id/edit, PUT /:id   düzenle
 *   POST /:id/stock      stok hareketi (yalnız sarf)
 *   POST /:id/status     pasife al / aktif yap
 * Çoka çok ilişki: ekipman tipleri (uyumlu tüm ekipman) ve tek tek ekipmanlar (barkodla).
 */
const express = require('express');
const mongoose = require('mongoose');
const QRCode = require('qrcode');
const Organization = require('../models/Organization');
const Konum = require('../models/Konum');
const EkipmanTipi = require('../models/EkipmanTipi');
const Demirbase = require('../models/Demirbase');
const Sarf = require('../models/Sarf');
const SarfHareketi = require('../models/SarfHareketi');
const Aksesuar = require('../models/Aksesuar');
const KONUM = require('../utils/konum');
const M = require('../utils/malzeme');
const SR = require('../utils/siralama');

const metin = (v, n = 300) => String(v || '').trim().slice(0, n);
const qrSvg = (text) => QRCode.toString(String(text), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const orgSecenekleri = () => Organization.find({ kademe: { $in: ['ake', 'alt_birim'] }, aktif: true }).select('ad slug').sort('ad').lean();
const tarih = (v) => { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d; };
const sayi = (v) => { const n = Number(String(v || '0').replace(',', '.')); return isFinite(n) && n >= 0 ? n : NaN; };
const idler = (v) => [].concat(v || []).filter(x => mongoose.isValidObjectId(x));
const LIMIT = 30;

function olustur(kind) {
  const sarfMi = kind === 'sarf';
  const Model = sarfMi ? Sarf : Aksesuar;
  const base = sarfMi ? '/consumables' : '/accessories';
  const router = express.Router();
  const ortak = { kind, base, sarfMi, icon: sarfMi ? 'fa-box-open' : 'fa-puzzle-piece' };

  async function formVerisi() {
    const [orglar, tipler, konumlar] = await Promise.all([
      orgSecenekleri(),
      EkipmanTipi.find({ aktif: true }).select('altKategori tipNotu').sort('altKategori').lean(),
      KONUM.seciliListe(),
    ]);
    return { orglar, tipler, konumlar, Sarf, Aksesuar };
  }

  // Formdan gelen alanları doğrula → { alanlar } ya da { hata }
  async function oku(b, t, mevcut) {
    const a = { ad: metin(b.ad, 200), aciklama: metin(b.aciklama, 1000), marka: metin(b.marka, 100), nfcId: metin(b.nfcId, 100), rfidEpc: metin(b.rfidEpc, 100) };
    if (!a.ad) return { hata: t.sup_err_name };
    const org = await Organization.findOne({ _id: mongoose.isValidObjectId(b.orgId) ? b.orgId : null, kademe: { $in: ['ake', 'alt_birim'] }, aktif: true }).select('slug').lean();
    if (!org) return { hata: t.sup_err_org };
    a.orgId = org._id; a._slug = org.slug;
    a.konumId = null;
    if (b.konumId) {
      const k = await Konum.findOne({ _id: mongoose.isValidObjectId(b.konumId) ? b.konumId : null, aktif: { $ne: false } }).select('_id').lean();
      if (!k) return { hata: t.depot_flash_target_bad };
      a.konumId = k._id;
    }
    a.ekipmanTipleri = idler(b.ekipmanTipleri);
    const kodlar = M.kodListesi(b.ekipmanKodlari);
    const bulunan = kodlar.length ? await Demirbase.find({ barkod: { $in: kodlar } }).select('_id barkod').lean() : [];
    const yok = kodlar.filter(k => !bulunan.some(x => x.barkod.toLowerCase() === k.toLowerCase()));
    if (yok.length) return { hata: t.sup_err_equip_codes(yok.join(', ')) };
    a.ekipmanlar = bulunan.map(x => x._id);
    if (sarfMi) {
      if (!Sarf.KATEGORILER.includes(b.kategori)) return { hata: t.sup_err_category };
      a.kategori = b.kategori;
      a.olcuBirimi = Sarf.OLCU_BIRIMLERI.includes(b.olcuBirimi) ? b.olcuBirimi : 'adet';
      a.uyariEsigi = sayi(b.uyariEsigi);
      if (isNaN(a.uyariEsigi)) return { hata: t.sup_err_number };
      a.skt = tarih(b.skt); a.tett = tarih(b.tett);
      if (Sarf.SKT_ZORUNLU.includes(a.kategori) && (!a.skt || !a.tett)) return { hata: t.sup_err_skt_required };
      if (!mevcut) { a.miktar = sayi(b.miktar); if (isNaN(a.miktar)) return { hata: t.sup_err_number }; }
    } else {
      a.model = metin(b.model, 100); a.seriNo = metin(b.seriNo, 100);
      a.durum = Aksesuar.DURUMLAR.includes(b.durum) ? b.durum : 'aktif';
    }
    return { alanlar: a };
  }

  router.get('/', async (req, res) => {
    const t = res.locals.t;
    try {
      const { q, org, kategori, durum, uyari, konum, sayfa = 1 } = req.query;
      const f = {};
      if (org && mongoose.isValidObjectId(org)) f.orgId = org;
      if (sarfMi && Sarf.KATEGORILER.includes(kategori)) f.kategori = kategori;
      if (!sarfMi && Aksesuar.DURUMLAR.includes(durum)) f.durum = durum;
      if (konum && mongoose.isValidObjectId(konum)) f.konumId = { $in: await KONUM.altAgacIdleri(konum) };
      if (q) { const re = new RegExp(esc(q), 'i'); f.$and = (f.$and || []).concat([{ $or: [{ ad: re }, { marka: re }, { barkod: re }] }]); }
      if (sarfMi && uyari === '1') f.$and = (f.$and || []).concat([M.sarfUyariFiltre()]);
      const sf = Math.max(1, parseInt(sayfa) || 1);
      const konumYolu = (x, harita) => (x.konumId && harita.map.get(String(x.konumId)) ? harita.yol(harita.map.get(String(x.konumId))) : '');
      const SIRA = {   // sütun → sıralama değeri (başlığa tıklanınca tüm kayıtlar üzerinden, sunucuda)
        ad: x => x.ad, org: x => x.orgId && x.orgId.ad, konum: x => x._konumYol,
        ...(sarfMi
          ? { kategori: x => t['sup_cat_' + x.kategori], stok: x => x.miktar, skt: x => { const d = x.skt || x.tett; return d ? new Date(d).getTime() : null; } }
          : { marka: x => [x.marka, x.model].filter(Boolean).join(' / '), durum: x => t['sup_status_' + x.durum] || x.durum }),
      };
      const sr = SR.oku(req.query, SIRA);
      SR.goruntuye(res, sr);
      const [toplam, orglar, harita] = await Promise.all([Model.countDocuments(f), orgSecenekleri(), KONUM.yolHaritasi()]);
      const { map, yol } = harita;
      let liste;
      if (!sr) {
        liste = await Model.find(f).populate('orgId', 'ad').sort({ ad: 1 }).skip((sf - 1) * LIMIT).limit(LIMIT).lean();
      } else {
        const hafif = await Model.find(f).select('ad kategori miktar skt tett marka model durum orgId konumId').populate('orgId', 'ad').sort({ ad: 1 }).lean();
        hafif.forEach(x => { x._konumYol = konumYolu(x, harita); });
        const { idler } = SR.sayfaIdleri(hafif, SIRA[sr.alan], sr, sf, LIMIT);
        liste = SR.idSirasinaDiz(await Model.find({ _id: { $in: idler } }).populate('orgId', 'ad').lean(), idler);
      }
      liste.forEach(x => { x.konumYol = x.konumId && map.get(String(x.konumId)) ? yol(map.get(String(x.konumId))) : ''; if (sarfMi) x.uyari = M.sarfUyari(x); });
      res.render('supply/list', { ...ortak, liste, orglar, filtre: req.query, sayfa: sf, toplam, toplamSayfa: Math.ceil(toplam / LIMIT), Sarf, Aksesuar });
    } catch (e) { req.flash('hata', t.sup_err_generic + e.message); res.redirect('/'); }
  });

  router.get('/new', async (req, res) => {
    res.render('supply/form', { ...ortak, kayit: null, kodlar: '', ...(await formVerisi()) });
  });

  router.post('/', async (req, res) => {
    const t = res.locals.t;
    try {
      const r = await oku(req.body, t, null);
      if (r.hata) { req.flash('hata', r.hata); return res.redirect(`${base}/new`); }
      const { _slug, ...a } = r.alanlar;
      a.barkod = await KONUM.benzersizBarkod(_slug);
      const k = await Model.create(a);
      if (sarfMi && k.miktar > 0) await SarfHareketi.create({ sarf: k._id, tur: 'giris', miktar: k.miktar, onceki: 0, sonraki: k.miktar, aciklama: t.sup_stock_initial });
      req.flash('basarili', t.sup_flash_created(k.ad));
      res.redirect(`${base}/${k._id}`);
    } catch (e) { req.flash('hata', t.sup_err_generic + e.message); res.redirect(`${base}/new`); }
  });

  router.get('/:id/edit', async (req, res) => {
    const t = res.locals.t;
    try {
      const k = await Model.findById(req.params.id).populate('ekipmanlar', 'barkod').lean();
      if (!k) { req.flash('hata', t.sup_err_not_found); return res.redirect(base); }
      res.render('supply/form', { ...ortak, kayit: k, kodlar: (k.ekipmanlar || []).map(x => x.barkod).join('\n'), ...(await formVerisi()) });
    } catch (e) { req.flash('hata', t.sup_err_generic + e.message); res.redirect(base); }
  });

  router.put('/:id', async (req, res) => {
    const t = res.locals.t, geri = `${base}/${req.params.id}`;
    try {
      const k = await Model.findById(req.params.id);
      if (!k) { req.flash('hata', t.sup_err_not_found); return res.redirect(base); }
      const r = await oku(req.body, t, k);
      if (r.hata) { req.flash('hata', r.hata); return res.redirect(`${geri}/edit`); }
      const { _slug, ...a } = r.alanlar;
      Object.assign(k, a);
      await k.save();
      req.flash('basarili', t.sup_flash_updated);
      res.redirect(geri);
    } catch (e) { req.flash('hata', t.sup_err_generic + e.message); res.redirect(geri); }
  });

  if (sarfMi) {
    router.post('/:id/stock', async (req, res) => {
      const t = res.locals.t, geri = `${base}/${req.params.id}`;
      try {
        const k = await Sarf.findById(req.params.id);
        if (!k) { req.flash('hata', t.sup_err_not_found); return res.redirect(base); }
        const tur = ['giris', 'cikis', 'sayim'].includes(req.body.tur) ? req.body.tur : null;
        const m = sayi(req.body.miktar);
        if (!tur || isNaN(m) || (tur !== 'sayim' && m <= 0)) { req.flash('hata', t.sup_err_number); return res.redirect(geri); }
        const onceki = k.miktar;
        let sonraki = tur === 'giris' ? onceki + m : (tur === 'cikis' ? onceki - m : m);
        if (sonraki < 0) { req.flash('hata', t.sup_err_stock_short(onceki)); return res.redirect(geri); }
        sonraki = Math.round(sonraki * 1000) / 1000;
        k.miktar = sonraki;
        await k.save();
        await SarfHareketi.create({ sarf: k._id, tur, miktar: m, onceki, sonraki, teslimAlan: metin(req.body.teslimAlan, 150), aciklama: metin(req.body.aciklama, 500) });
        req.flash('basarili', t.sup_flash_stock(onceki, sonraki));
      } catch (e) { req.flash('hata', t.sup_err_generic + e.message); }
      res.redirect(geri);
    });
  }

  router.post('/:id/status', async (req, res) => {
    const t = res.locals.t, geri = `${base}/${req.params.id}`;
    try {
      const k = await Model.findById(req.params.id);
      if (!k) { req.flash('hata', t.sup_err_not_found); return res.redirect(base); }
      k.aktif = k.aktif === false;
      await k.save();
      req.flash('basarili', t.sup_flash_status);
    } catch (e) { req.flash('hata', t.sup_err_generic + e.message); }
    res.redirect(geri);
  });

  router.get('/:id', async (req, res) => {
    const t = res.locals.t;
    try {
      const k = await Model.findById(req.params.id)
        .populate('orgId', 'ad slug')
        .populate('ekipmanTipleri', 'altKategori tipNotu')
        .populate({ path: 'ekipmanlar', select: 'barkod marka model ekipmanTipi', populate: { path: 'ekipmanTipi', select: 'altKategori' } })
        .lean();
      if (!k) { req.flash('hata', t.sup_err_not_found); return res.redirect(base); }
      const hareketler = sarfMi ? await SarfHareketi.find({ sarf: k._id }).sort({ tarih: -1, createdAt: -1 }).limit(30).lean() : [];
      res.render('supply/detail', {
        ...ortak, kayit: k, hareketler, uyari: sarfMi ? M.sarfUyari(k) : null,
        konumYol: k.konumId ? await KONUM.yolOf(k.konumId) : '', qr: await qrSvg(k.barkod || ''),
      });
    } catch (e) { req.flash('hata', t.sup_err_generic + e.message); res.redirect(base); }
  });

  return router;
}

module.exports = { sarf: olustur('sarf'), aksesuar: olustur('aks') };
