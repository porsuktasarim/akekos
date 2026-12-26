'use strict';
/**
 * Ekipler (alt birimler) — akreditasyon, üyelik, ekip içi görev, mentorluk — /teams
 *   GET  /                        alt birim listesi (akreditasyon, üye / asgari, uyarı)
 *   GET  /:id                     ekip sayfası: akreditasyon + geçmiş, üyeler ve görevleri, mentörler
 *   POST /:id/members             üye ekle (kişi, görevler)        POST /:id/members/:mid   görevleri güncelle
 *   POST /:id/members/:mid/remove üyeyi çıkar (pasife alma; çıkış tarihi yazılır)
 *   POST /:id/mentors             mentör ata (yalnız akredite olmayan ekiplerde)    POST /:id/mentors/:mid/remove  mentörlüğü bitir
 * Akreditasyon kayıtları /accreditations altındadır.  Yetki katmanı henüz yok (aşama 3B).
 */
const express = require('express');
const mongoose = require('mongoose');
const Organization = require('../models/Organization');
const Personel = require('../models/Personel');
const Akreditasyon = require('../models/Akreditasyon');
const EkipUyelik = require('../models/EkipUyelik');
const EkipMentor = require('../models/EkipMentor');
const EkipGorevi = require('../models/EkipGorevi');
const Ayar = require('../models/Ayar');
const A = require('../utils/akreditasyon');
const E = require('../utils/ekip');

const router = express.Router();
const gecerliId = id => mongoose.isValidObjectId(id);
const liste = v => (Array.isArray(v) ? v : v ? [v] : []).filter(gecerliId);

async function uyariGun() { const V = Ayar.VARSAYILAN; return Number(await Ayar.al('akrUyariGun', V.akrUyariGun)) || V.akrUyariGun; }

router.get('/', async (req, res) => {
  try {
    const birimler = await Organization.find({ kademe: 'alt_birim', aktif: true }).select('ad slug ust').populate('ust', 'ad').sort('slug').lean();
    const oz = await E.ozetler(birimler.map(b => b._id), await uyariGun());
    res.render('teams/list', { baslik: res.locals.t.team_title, birimler: birimler.map(b => ({ b, o: oz.get(String(b._id)) })), A });
  } catch (e) { req.flash('hata', e.message); res.redirect('/'); }
});

async function ekipBul(req, res) {
  if (!gecerliId(req.params.id)) { res.redirect('/teams'); return null; }
  const org = await Organization.findOne({ _id: req.params.id, kademe: 'alt_birim' }).populate('ust', 'ad').lean();
  if (!org) { res.redirect('/teams'); return null; }
  return org;
}

router.get('/:id', async (req, res) => {
  try {
    const org = await ekipBul(req, res); if (!org) return;
    const ug = await uyariGun();
    const [akrler, uyeler, mentorlar, gorevler] = await Promise.all([
      Akreditasyon.find({ hedef: 'ekip', org: org._id, aktif: true }).populate('hizmetAlani').sort('-baslangic').lean(),
      EkipUyelik.find({ org: org._id, aktif: true }).populate('personel', 'ad soyad aktif unvan orgId').populate('gorevler', 'ad').lean(),
      EkipMentor.find({ org: org._id, aktif: true }).populate('personel', 'ad soyad').lean(),
      EkipGorevi.find({ aktif: true }).sort({ sira: 1, ad: 1 }).lean(),
    ]);
    const yerliAkr = akrler.find(a => A.yerli(a)) || null;
    const gecmis = akrler.filter(a => a !== yerliAkr);
    const gorunen = yerliAkr ? A.gorunen(yerliAkr, ug) : null;
    const asgari = yerliAkr ? A.asgariUye(yerliAkr.hizmetAlani, yerliAkr.duzey) : null;

    // Üyelerin canlı uygunluk durumu (ekip akreditasyonuna göre)
    const kisiAkr = uyeler.length ? await Akreditasyon.find({ hedef: 'kisi', personel: { $in: uyeler.map(u => u.personel && u.personel._id).filter(Boolean) }, aktif: true }).populate('hizmetAlani', 'ad').lean() : [];
    const kmap = new Map();
    kisiAkr.forEach(a => { const k = String(a.personel); if (!kmap.has(k)) kmap.set(k, []); kmap.get(k).push(a); });
    uyeler.forEach(u => { u.akrler = u.personel ? kmap.get(String(u.personel._id)) || [] : []; u.uygun = A.uyeUygunMu(yerliAkr, u.akrler); });
    uyeler.sort((a, b) => `${a.personel ? a.personel.ad : ''} ${a.personel ? a.personel.soyad : ''}`.localeCompare(`${b.personel ? b.personel.ad : ''} ${b.personel ? b.personel.soyad : ''}`, 'tr'));

    // Eklenebilecek kişiler: ekibin AKE'sine bağlı, aktif, üye olmayan; mentör adayı: etkin akreditasyonu olan, üye olmayan
    const ake = await E.akeBul(org._id);
    const birimIds = ake ? await E.akeBirimleri(ake) : [org._id];
    const uyeIds = new Set(uyeler.map(u => String(u.personel && u.personel._id)));
    const adaylar = (await Personel.find({ aktif: true, orgId: { $in: birimIds } }).select('ad soyad unvan').sort('ad soyad').collation({ locale: 'tr' }).lean()).filter(p => !uyeIds.has(String(p._id)));
    let mentorAdaylar = [];
    if (!yerliAkr) {
      const hepsiAkr = await Akreditasyon.find({ hedef: 'kisi', aktif: true, durum: 'aktif' }).populate('personel', 'ad soyad aktif').populate('hizmetAlani', 'ad').lean();
      const goster = new Map();
      hepsiAkr.filter(a => A.etkin(a) && a.personel && a.personel.aktif !== false && !uyeIds.has(String(a.personel._id))).forEach(a => {
        const k = String(a.personel._id);
        if (!goster.has(k)) goster.set(k, { p: a.personel, alanlar: [] });
        goster.get(k).alanlar.push(a.hizmetAlani ? `${a.hizmetAlani.ad}${a.duzey ? ' / ' + a.duzey : ''}` : '');
      });
      const mentorIds = new Set(mentorlar.map(m => String(m.personel && m.personel._id)));
      mentorAdaylar = [...goster.values()].filter(x => !mentorIds.has(String(x.p._id))).sort((a, b) => `${a.p.ad} ${a.p.soyad}`.localeCompare(`${b.p.ad} ${b.p.soyad}`, 'tr'));
    }
    res.render('teams/detail', { baslik: org.ad, org, yerliAkr, gecmis, gorunen, asgari, uyeler, mentorlar, gorevler, adaylar, mentorAdaylar, A });
  } catch (e) { req.flash('hata', e.message); res.redirect('/teams'); }
});

// ── Üyeler ───────────────────────────────────────────────────────────────────
router.post('/:id/members', async (req, res) => {
  const t = res.locals.t;
  const org = await ekipBul(req, res); if (!org) return;
  try {
    if (!gecerliId(req.body.personel)) throw new Error(t.ekip_err_person);
    const p = await Personel.findById(req.body.personel).select('ad soyad aktif orgId').lean();
    if (!p) throw new Error(t.ekip_err_person);
    if (await EkipUyelik.exists({ org: org._id, personel: p._id, aktif: true })) throw new Error(t.ekip_err_dup(E.adSoyad(p)));
    await E.uyeKontrol(org, p);
    const gorevler = await E.gorevKontrol(org._id, liste(req.body.gorevler));
    await EkipUyelik.create({ org: org._id, personel: p._id, gorevler });
    req.flash('basarili', t.ekip_member_added(E.adSoyad(p)));
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(`/teams/${org._id}#uyeler`);
});

router.post('/:id/members/:mid', async (req, res) => {
  const t = res.locals.t;
  const org = await ekipBul(req, res); if (!org) return;
  try {
    const u = gecerliId(req.params.mid) ? await EkipUyelik.findOne({ _id: req.params.mid, org: org._id, aktif: true }) : null;
    if (!u) throw new Error(t.ekip_err_member);
    u.gorevler = await E.gorevKontrol(org._id, liste(req.body.gorevler), u._id);
    await u.save();
    req.flash('basarili', t.ekip_roles_saved);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(`/teams/${org._id}#uyeler`);
});

router.post('/:id/members/:mid/remove', async (req, res) => {
  const org = await ekipBul(req, res); if (!org) return;
  if (gecerliId(req.params.mid)) await EkipUyelik.updateOne({ _id: req.params.mid, org: org._id, aktif: true }, { $set: { aktif: false, cikis: new Date() } });
  req.flash('basarili', res.locals.t.ekip_member_removed);
  res.redirect(`/teams/${org._id}#uyeler`);
});

// ── Mentörler ────────────────────────────────────────────────────────────────
router.post('/:id/mentors', async (req, res) => {
  const t = res.locals.t;
  const org = await ekipBul(req, res); if (!org) return;
  try {
    if (!gecerliId(req.body.personel)) throw new Error(t.ekip_err_person);
    const p = await Personel.findById(req.body.personel).select('ad soyad aktif').lean();
    if (!p) throw new Error(t.ekip_err_person);
    if (await EkipMentor.exists({ org: org._id, personel: p._id, aktif: true })) throw new Error(t.ekip_err_mentor_dup(E.adSoyad(p)));
    await E.mentorKontrol(org, p);
    await EkipMentor.create({ org: org._id, personel: p._id });
    req.flash('basarili', t.ekip_mentor_added(E.adSoyad(p)));
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(`/teams/${org._id}#mentorler`);
});

router.post('/:id/mentors/:mid/remove', async (req, res) => {
  const org = await ekipBul(req, res); if (!org) return;
  if (gecerliId(req.params.mid)) await EkipMentor.updateOne({ _id: req.params.mid, org: org._id, aktif: true }, { $set: { aktif: false, bitis: new Date() } });
  req.flash('basarili', res.locals.t.ekip_mentor_removed);
  res.redirect(`/teams/${org._id}#mentorler`);
});

module.exports = router;
