'use strict';
/**
 * Personel kimlik kartı — /personnel/:id/...
 *   GET  /:id/foto            fotoğrafı sunar (kimlik doğrulamalı)
 *   POST /:id/foto            fotoğraf yükler (duzenle)       POST /:id/foto/remove   kaldırır (yonet)
 *   GET  /:id/kimlik          yazdırılabilir kimlik kartı: ön ve arka yüz, 55 × 85 mm (duzenle)
 *   POST /:id/kimlik/kod      karekod kodunu yeniler; eski karekod geçersiz olur (yonet)
 * Karekod /k/<kod> adresine gider (herkese açık doğrulama sayfası ayrı iştir).
 */
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const Personel = require('../models/Personel');
const Organization = require('../models/Organization');
const BirimTuru = require('../models/BirimTuru');
const K = require('../utils/kimlik');
const ANTET = require('../utils/antet');
const D = require('../utils/degisiklik');
const Y = require('../utils/yetki');

const router = express.Router();
const yukle = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });
const gecerliId = id => mongoose.isValidObjectId(id);
const geriGit = id => `/personnel/${id}#kimlik`;

router.get('/:id/foto', Y.kisiGerek('oku'), async (req, res) => {
  try {
    const p = await Personel.findById(req.params.id).select('foto').lean();
    if (!p || !p.foto || !p.foto.yol) return res.status(404).end();
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.type('jpg').sendFile(K.fotoYolu(p._id, p.foto.yol));
  } catch (e) { res.status(404).end(); }
});

router.post('/:id/foto', Y.kisiGerek('duzenle'), yukle.single('foto'), async (req, res) => {
  const t = res.locals.t;
  try {
    const p = await Personel.findById(req.params.id);
    if (!p) return res.redirect('/personnel');
    if (!req.file) { req.flash('hata', t.kimlik_foto_none); return res.redirect(geriGit(p._id)); }
    let ad;
    try { ad = await K.fotoKaydet(p._id, req.file.buffer); }
    catch (e) { req.flash('hata', e.kod === 'KUCUK' ? t.kimlik_foto_small(K.EN_AZ_PIKSEL) : t.kimlik_foto_bad); return res.redirect(geriGit(p._id)); }
    const eski = p.foto && p.foto.yol;
    p.foto = { yol: ad, tarih: new Date() };
    await p.save();
    await K.fotoSil(p._id, eski);
    await D.yaz(req, { tur: 'kimlik', hedef: p._id, personel: p._id, islem: 'foto', ozet: t.kimlik_log_photo });
    req.flash('basarili', t.kimlik_foto_saved);
    res.redirect(geriGit(p._id));
  } catch (e) { req.flash('hata', e.message); res.redirect(`/personnel/${req.params.id}`); }
});

router.post('/:id/foto/remove', Y.kisiGerek('yonet'), async (req, res) => {
  const t = res.locals.t;
  try {
    const p = await Personel.findById(req.params.id);
    if (!p) return res.redirect('/personnel');
    const eski = p.foto && p.foto.yol;
    p.foto = { yol: '', tarih: null };
    await p.save();
    await K.fotoSil(p._id, eski);
    await D.yaz(req, { tur: 'kimlik', hedef: p._id, personel: p._id, islem: 'foto_kaldir', ozet: t.kimlik_log_photo_removed });
    req.flash('basarili', t.kimlik_foto_removed);
    res.redirect(geriGit(p._id));
  } catch (e) { req.flash('hata', e.message); res.redirect(`/personnel/${req.params.id}`); }
});

/** Kod yoksa üretir; çakışırsa yeniden dener */
async function kodSagla(p, yenile) {
  if (p.kimlikKodu && !yenile) return p.kimlikKodu;
  for (let i = 0; i < 5; i++) {
    const kod = K.kodUret();
    try {
      await Personel.updateOne({ _id: p._id }, { $set: { kimlikKodu: kod, kimlikKoduTarihi: new Date() } });
      p.kimlikKodu = kod; return kod;
    } catch (e) { if (e.code !== 11000) throw e; }
  }
  throw new Error('kod');
}

router.post('/:id/kimlik/kod', Y.kisiGerek('yonet'), async (req, res) => {
  const t = res.locals.t;
  try {
    const p = await Personel.findById(req.params.id).select('kimlikKodu').lean();
    if (!p) return res.redirect('/personnel');
    const aciklama = D.aciklamaOku(req.body.aciklama, t);
    await kodSagla(p, true);
    await D.yaz(req, { tur: 'kimlik', hedef: p._id, personel: p._id, islem: 'kod_yenile', ozet: t.kimlik_log_code, aciklama });
    req.flash('basarili', t.kimlik_code_renewed);
    res.redirect(geriGit(p._id));
  } catch (e) { req.flash('hata', e.message); res.redirect(`/personnel/${req.params.id}`); }
});

router.get('/:id/kimlik', Y.kisiGerek('duzenle'), async (req, res) => {
  try {
    if (!gecerliId(req.params.id)) return res.redirect('/personnel');
    const p = await Personel.findById(req.params.id).select('ad soyad unvan orgId foto kimlikKodu aktif').lean();
    if (!p) return res.redirect('/personnel');
    const kod = await kodSagla(p, false);
    const ake = p.orgId ? await Organization.findById(p.orgId).select('ad antetAdi birimTuru').lean() : null;
    const tur = ake && ake.birimTuru ? await BirimTuru.findById(ake.birimTuru).select('sonek').lean() : null;
    const tamAd = ake ? BirimTuru.adOlustur(ake.ad, tur && tur.sonek) : '';
    const yaz = K.kartYazilari(p, tamAd, ake && ake.antetAdi);
    const adlar = await ANTET.baslikAdlari(p.orgId);
    res.render('personnel/kimlik', {
      p, yaz, ilAd: adlar.ilAd, fotoVar: !!(p.foto && p.foto.yol), rozet: K.rozetler(),
      qr: await K.qrSvg(`${K.tabanUrl(req)}/k/${kod}`),
    });
  } catch (e) { req.flash('hata', e.message); res.redirect('/personnel/' + req.params.id); }
});

module.exports = router;
