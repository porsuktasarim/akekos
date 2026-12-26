'use strict';
/**
 * Personel KKD zimmeti (aşama 2B) — /personnel altında, personel yönlendiricisinden ÖNCE bağlanır:
 *   GET  /:id/kkd                zimmet sayfası (mevcut zimmet, geçmiş, yeni zimmet)    POST /:id/kkd   zimmet ver
 *   POST /:id/kkd/:zid/return    iade al (iade tarihi yazılır, geçmiş korunur)
 *   POST /:id/kkd/:zid/remove    hatalı kaydı pasife al
 *   GET  /:id/kkd/tutanak        yazdırılabilir "Malzeme Zimmet ve Taahhüt Tutanağı"
 * Kalemler Ayarlar > KKD Kalemleri'ndendir; beden tanımlıysa seçilmesi zorunludur. Yetki katmanı henüz yok.
 */
const express = require('express');
const mongoose = require('mongoose');
const Personel = require('../models/Personel');
const KkdKalemi = require('../models/KkdKalemi');
const KkdZimmet = require('../models/KkdZimmet');
const KkdStok = require('../models/KkdStok');
const LOGO = require('../utils/logo');
const ANTET = require('../utils/antet');
const { tarihOku } = require('../utils/belge');

const Y = require('../utils/yetki');
const router = express.Router();
const gecerliId = id => mongoose.isValidObjectId(id);
const metin = (v, n = 300) => String(v || '').trim().slice(0, n);

async function kisiBul(req, res) {
  if (!gecerliId(req.params.id)) { res.redirect('/personnel'); return null; }
  const p = await Personel.findById(req.params.id).select('ad soyad tur unvan orgId aktif').populate('orgId', 'ad slug').lean();
  if (!p) { res.redirect('/personnel'); return null; }
  return p;
}

/** Form alanlarını doğrular. Dönüş: { hata } | { alanlar } */
async function oku(body, t, p) {
  if (!gecerliId(body.kalem)) return { hata: t.kkd_err_item };
  const kalem = await KkdKalemi.findById(body.kalem).lean();
  if (!kalem || kalem.aktif === false) return { hata: t.kkd_err_item };
  const bedenler = KkdKalemi.bedenListesi(kalem.bedenler);
  let beden = metin(body.beden, 30);
  if (bedenler.length) {
    const bulunan = bedenler.find(b => b.toLocaleLowerCase('tr-TR') === beden.toLocaleLowerCase('tr-TR'));
    if (!bulunan) return { hata: beden ? t.kkd_err_size_bad(kalem.ad, bedenler.join(', ')) : t.kkd_err_size_req(kalem.ad) };
    beden = bulunan;
  } else beden = '';
  const adet = body.adet === undefined || body.adet === '' ? 1 : parseInt(body.adet, 10);
  if (!(adet >= 1 && adet <= 99)) return { hata: t.kkd_err_qty };
  const teslim = tarihOku(body.teslimTarihi);
  if (teslim === undefined) return { hata: t.pdoc_err_date(body.teslimTarihi) };
  // stok girişi seçildiyse kalemine ait olmalı; marka/model/renk girilmemişse girişten alınır
  let stok = null;
  if (body.stok) {
    stok = gecerliId(body.stok) ? await KkdStok.findOne({ _id: body.stok, kalem: kalem._id, aktif: true }).lean() : null;
    if (!stok) return { hata: t.kkd_err_stock };
  }
  const al = (k) => (body[k] !== undefined && String(body[k]).trim() !== '' ? metin(body[k], 100) : (stok ? stok[k] || '' : ''));
  return { kalem, alanlar: { personel: p._id, kalem: kalem._id, stok: stok ? stok._id : null, beden, marka: al('marka'), model: al('model'), renk: al('renk'), adet, teslimTarihi: teslim || new Date(), not: metin(body.not, 500) } };
}

const kalemler = () => KkdKalemi.find({ aktif: true }).sort({ sira: 1, ad: 1 }).lean();

router.get('/:id/kkd', Y.kisiGerek('oku'), async (req, res) => {
  const p = await kisiBul(req, res); if (!p) return;
  const [liste, kayitlar, girisler] = await Promise.all([
    kalemler(),
    KkdZimmet.find({ personel: p._id, aktif: true }).populate('kalem', 'ad').sort('-teslimTarihi').lean(),
    KkdStok.find({ aktif: true }).sort({ tarih: -1 }).lean(),
  ]);
  const grup = {}; girisler.forEach(g => { (grup[String(g.kalem)] = grup[String(g.kalem)] || []).push({ id: String(g._id), marka: g.marka || '', model: g.model || '', renk: g.renk || '', tarih: g.tarih, faturaNo: g.faturaNo || '' }); });
  res.render('personnel/kkd', { baslik: res.locals.t.kkd_title, p, kalemler: liste, girisGrup: grup, mevcut: kayitlar.filter(x => !x.iadeTarihi), gecmis: kayitlar.filter(x => x.iadeTarihi), KK: KkdKalemi });
});

router.post('/:id/kkd', Y.kisiGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    const p = await kisiBul(req, res); if (!p) return;
    const r = await oku(req.body, t, p);
    if (r.hata) { req.flash('hata', r.hata); return res.redirect(`/personnel/${p._id}/kkd`); }
    await KkdZimmet.create(r.alanlar);
    req.flash('basarili', t.kkd_given(r.kalem.ad));
    res.redirect(`/personnel/${p._id}/kkd`);
  } catch (e) { req.flash('hata', t.kkd_err_generic + e.message); res.redirect(`/personnel/${req.params.id}/kkd`); }
});

async function zimmetBul(req, res) {
  const p = await kisiBul(req, res); if (!p) return {};
  if (!gecerliId(req.params.zid)) { res.redirect(`/personnel/${p._id}/kkd`); return {}; }
  const z = await KkdZimmet.findOne({ _id: req.params.zid, personel: p._id, aktif: true }).lean();
  if (!z) { res.redirect(`/personnel/${p._id}/kkd`); return {}; }
  return { p, z };
}

router.post('/:id/kkd/:zid/return', Y.kisiGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  const { p, z } = await zimmetBul(req, res); if (!z) return;
  const iade = tarihOku(req.body.iadeTarihi);
  if (iade === undefined) { req.flash('hata', t.pdoc_err_date(req.body.iadeTarihi)); return res.redirect(`/personnel/${p._id}/kkd`); }
  const tarih = iade || new Date();
  if (z.teslimTarihi && tarih < new Date(z.teslimTarihi)) { req.flash('hata', t.kkd_err_return_order); return res.redirect(`/personnel/${p._id}/kkd`); }
  await KkdZimmet.updateOne({ _id: z._id }, { $set: { iadeTarihi: tarih } });
  req.flash('basarili', t.kkd_returned);
  res.redirect(`/personnel/${p._id}/kkd`);
});

router.post('/:id/kkd/:zid/remove', Y.kisiGerek('yonet'), async (req, res) => {
  const { p, z } = await zimmetBul(req, res); if (!z) return;
  await KkdZimmet.updateOne({ _id: z._id }, { $set: { aktif: false } });
  req.flash('basarili', res.locals.t.kkd_removed);
  res.redirect(`/personnel/${p._id}/kkd`);
});

// Yazdırılabilir tutanak: tüm KKD kalemleri iki sütunda; kişide zimmetli olanların "Var" hücresi dolu (beden, adet)
router.get('/:id/kkd/tutanak', Y.kisiGerek('oku'), async (req, res) => {
  try {
    const p = await kisiBul(req, res); if (!p) return;
    const [liste, kayitlar] = await Promise.all([
      KkdKalemi.find().sort({ sira: 1, ad: 1 }).lean(),
      KkdZimmet.find({ personel: p._id, aktif: true, iadeTarihi: null }).lean(),
    ]);
    const kayitMap = new Map();
    kayitlar.forEach(z => { const a = String(z.kalem); if (!kayitMap.has(a)) kayitMap.set(a, []); kayitMap.get(a).push(z); });
    const sat = [];
    liste.forEach(kl => {
      const z = kayitMap.get(String(kl._id)) || [];
      if (kl.aktif === false && !z.length) return;          // pasif kalem yalnız zimmet varsa görünür
      const toplam = z.reduce((s, x) => s + (x.adet || 1), 0);
      const bedenler = [...new Set(z.map(x => x.beden).filter(Boolean))];
      sat.push({ ad: kl.ad, var: z.length > 0, beden: bedenler.join(', '), adet: toplam });
    });
    const ad = new Map(liste.map(x => [String(x._id), x.ad]));
    const detay = kayitlar.map(z => ({ ad: ad.get(String(z.kalem)) || '', beden: z.beden || '', marka: z.marka || '', model: z.model || '', renk: z.renk || '', adet: z.adet || 1 }))
      .sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    const yari = Math.ceil(sat.length / 2);
    const [logolar, adlar] = await Promise.all([LOGO.cikti('tutanak', p.orgId && p.orgId._id), ANTET.baslikAdlari(p.orgId && p.orgId._id)]);
    res.render('personnel/kkd-tutanak', { p, detay, sol: sat.slice(0, yari), sag: sat.slice(yari), satirSayisi: yari, logolar, ilAd: adlar.ilAd, birimAd: adlar.birimAd });
  } catch (e) { req.flash('hata', e.message); res.redirect('/personnel/' + req.params.id + '/kkd'); }
});

router._oku = oku;   // test için
module.exports = router;
