'use strict';
/**
 * Eğitim Takibi — /trainings
 * Her kişi için "gerekli" eğitimler: zorunlu işaretli türler (iç personel) + kişisel akreditasyonlarının (hizmet alanı · düzey) gerekli kıldığı türler.
 * Satır = (kişi, eğitim türü); durum belge takibiyle aynıdır: eksik · dosya bekleniyor · süresi geçmiş · yaklaşıyor · tamam.
 * Üstte eğitim türü özeti: türün hangi belge türüne denk geldiği, kaç kişiden gerekli, kaçı tamam, kaçında sorun var.
 */
const express = require('express');
const mongoose = require('mongoose');
const Organization = require('../models/Organization');
const Personel = require('../models/Personel');
const EgitimTuru = require('../models/EgitimTuru');
const PersonelEgitim = require('../models/PersonelEgitim');
const Akreditasyon = require('../models/Akreditasyon');
const Ayar = require('../models/Ayar');
const Eg = require('../utils/egitim');
const Y = require('../utils/yetki');

const router = express.Router();
const metin = (v, n = 300) => String(v || '').trim().slice(0, n);
const gecerliId = id => mongoose.isValidObjectId(id);

router.get('/', async (req, res) => {
  try {
    const f = { durum: metin(req.query.durum, 12) || 'sorun', org: metin(req.query.org, 30), tur: metin(req.query.tur, 30) };
    const uyariGun = Number(await Ayar.al('belgeUyariGun', Ayar.VARSAYILAN.belgeUyariGun)) || 60;
    const pq = { aktif: true };
    const kapsam = await Y.kapsamKisiler(req);
    if (kapsam) pq._id = { $in: kapsam };
    if (gecerliId(f.org)) pq.orgId = f.org;
    const [kisiler, turler, orglar] = await Promise.all([
      Personel.find(pq).select('ad soyad tur orgId yedek').populate('orgId', 'ad').sort('ad soyad').collation({ locale: 'tr' }).lean(),
      EgitimTuru.find({ aktif: true }).populate('belgeTuru', 'ad').sort({ sira: 1, ad: 1 }).lean(),
      Organization.find({ kademe: { $in: ['ake', 'alt_birim'] }, aktif: true }).select('ad').sort('ad').lean(),
    ]);
    const idler = kisiler.map(k => k._id);
    const [kayitlar, akrler] = await Promise.all([
      PersonelEgitim.find({ personel: { $in: idler }, aktif: true }).lean(),
      Akreditasyon.find({ hedef: 'kisi', personel: { $in: idler }, aktif: true, durum: { $in: ['aktif', 'askida'] } }).populate('hizmetAlani', 'ad duzeyler').lean(),
    ]);
    const kg = new Map(), ag = new Map();
    kayitlar.forEach(e => { const k = String(e.personel); if (!kg.has(k)) kg.set(k, []); kg.get(k).push(e); });
    akrler.forEach(a => { const k = String(a.personel); if (!ag.has(k)) ag.set(k, []); ag.get(k).push(a); });

    const satirlar = [], tOzet = new Map(turler.map(t => [String(t._id), { tur: t, gerekli: 0, tamam: 0, sorun: 0, kisi: 0 }]));
    for (const k of kisiler) {
      const kk = kg.get(String(k._id)) || [];
      const o = Eg.ozet(turler, kk, Eg.gerekliHarita(ag.get(String(k._id)) || []), k.tur !== 'dis', uyariGun);
      for (const s of o.satirlar) {
        const sid = String(s.tur._id), ts = tOzet.get(sid), gerekli = s.zorunlu || s.akr.length > 0;
        if (s.kayitlar.length) ts.kisi++;
        if (gerekli) { ts.gerekli++; if (s.durum === 'tamam') ts.tamam++; else ts.sorun++; }
        if (!gerekli && !s.kayitlar.length) continue;                                  // bu kişiyi ilgilendirmeyen tür
        if (gecerliId(f.tur) && sid !== f.tur) continue;
        if (f.durum === 'sorun' ? (s.durum === 'tamam' || s.durum === 'yok') : (f.durum !== 'hepsi' && s.durum !== f.durum)) continue;
        const sure = s.kayitlar.map(x => x.sure).filter(x => x.gun !== null).sort((a, b) => a.gun - b.gun)[0] || null;
        satirlar.push({ k, tur: s.tur, durum: s.durum, sure, zorunlu: s.zorunlu, akr: s.akr, kayit: s.kayitlar.length });
      }
    }
    const SIRA = { gecmis: 0, eksik: 1, bekliyor: 2, yaklasiyor: 3, tamam: 4, yok: 5 };
    satirlar.sort((a, b) => SIRA[a.durum] - SIRA[b.durum]);
    const sayac = {}; satirlar.forEach(s => { sayac[s.durum] = (sayac[s.durum] || 0) + 1; });
    res.render('trainings/list', { baslik: res.locals.t.eg_track_title, satirlar: satirlar.slice(0, 1000), kesildi: satirlar.length > 1000, sayac, filtre: f, orglar, turler, ozet: [...tOzet.values()], uyariGun });
  } catch (e) { req.flash('hata', e.message); res.redirect('/personnel'); }
});

module.exports = router;
