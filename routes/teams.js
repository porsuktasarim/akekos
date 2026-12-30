'use strict';
/**
 * Ekipler (alt birimler) — akreditasyon, üyelik, ekip içi görev, mentorluk — /teams
 *   GET  /                        alt birim listesi (akreditasyon, üye / asgari, uyarı)
 *   GET  /:id                     ekip sayfası: akreditasyon + geçmiş, üyeler ve görevleri, mentörler
 *   POST /:id/members             üye ekle (kişi, görevler)        POST /:id/members/:mid   görevleri güncelle
 *   POST /:id/members/:mid/remove üyeyi çıkar (pasife alma; çıkış tarihi yazılır)
 *   POST /:id/mentors             mentör ata (yalnız akredite olmayan ekiplerde)    POST /:id/mentors/:mid/remove  mentörlüğü bitir
 * Tarihler (giriş, çıkış, mentörlük başlangıç/bitiş) elle girilir; görev değişikliği, çıkarma ve mentörlük bitirme açıklama (gerekçe) ister ve DegisiklikKaydi'na yazılır.
 * Akreditasyon kayıtları /accreditations altındadır.
 * Yetki (3B): liste ve sayfa için en az 'oku' (ekibin üyesi/mentörü), değişiklikler için ekipte 'yonet' (ya da tam yetki) — utils/yetki.js.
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
const DegisiklikKaydi = require('../models/DegisiklikKaydi');
const D = require('../utils/degisiklik');
const A = require('../utils/akreditasyon');
const E = require('../utils/ekip');
const Y = require('../utils/yetki');
const EgitimTuru = require('../models/EgitimTuru');
const Tal = require('../utils/talimat');
const TalimatTanimlari = require('../utils/formlar/tanim').LISTE.filter(f => f.talimat);
const PersonelEgitim = require('../models/PersonelEgitim');
const { _oku: egitimOku } = require('./personnelEgitim');

const router = express.Router();
const gecerliId = id => mongoose.isValidObjectId(id);
/** Kişi sayfasından gelen istekler (donus=personel:<id>) aynı kişi sayfasına döner; yoksa ekip sayfasına */
const geri = (req, org) => { const m = /^personel:([0-9a-f]{24})$/.exec(String(req.body.donus || '')); return m ? `/personnel/${m[1]}#ekipler` : `/teams/${org._id}#uyeler`; };
const liste = v => (Array.isArray(v) ? v : v ? [v] : []).filter(gecerliId);

async function bildirimGun() { const V = Ayar.VARSAYILAN; return Number(await Ayar.al('akrBildirimGun', V.akrBildirimGun)) || V.akrBildirimGun; }
async function uyariGun() { const V = Ayar.VARSAYILAN; return Number(await Ayar.al('akrUyariGun', V.akrUyariGun)) || V.akrUyariGun; }

router.get('/', async (req, res) => {
  try {
    const gorunur = req.yetki.tam ? null : Object.keys(req.yetki.ekipler);
    const birimler = await Organization.find({ kademe: 'alt_birim', aktif: true, ...(gorunur ? { _id: { $in: gorunur } } : {}) }).select('ad slug ust').populate('ust', 'ad').sort('slug').lean();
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

router.get('/:id', Y.ekipGerek('oku'), async (req, res) => {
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
    const degisiklikler = await DegisiklikKaydi.find({ org: org._id }).sort({ tarih: -1 }).limit(30).lean();
    res.render('teams/detail', { ROLLER: require('../utils/operasyon').ROLLER, ROLLER_GOREV: ['ekip_lideri', 'lider_yardimcisi'], baslik: org.ad, org, yerliAkr, gecmis, gorunen, asgari, uyeler, mentorlar, gorevler, adaylar, mentorAdaylar, A, degisiklikler, bildirimGun: await bildirimGun(), akr: await akrAyar(), duzey: Y.ekipDuzeyi(req, org._id) });
  } catch (e) { req.flash('hata', e.message); res.redirect('/teams'); }
});

async function akrAyar() { const V = Ayar.VARSAYILAN; return { giderGun: Number(await Ayar.al('akrGiderGun', V.akrGiderGun)) || V.akrGiderGun, askiGun: Number(await Ayar.al('akrAskiGun', V.akrAskiGun)) || V.akrAskiGun }; }

// ── Toplu eğitim girişi (ekip üyelerinin seçilenlerine aynı eğitim kaydı) ─────
async function egitimFormu(req, res, org, ham) {
  const [uyeler, turler] = await Promise.all([
    EkipUyelik.find({ org: org._id, aktif: true }).populate('personel', 'ad soyad aktif unvan').lean(),
    EgitimTuru.find({ aktif: true }).populate('belgeTuru', 'ad').sort({ sira: 1, ad: 1 }).lean(),
  ]);
  const kisiler = uyeler.map(u => u.personel).filter(p => p && p.aktif !== false)
    .sort((a, b) => `${a.ad} ${a.soyad}`.localeCompare(`${b.ad} ${b.soyad}`, 'tr'));
  res.render('teams/egitim-form', { baslik: res.locals.t.eg_bulk_title, org, kisiler, turler, ham: ham || null });
}
router.get('/:id/egitim/new', Y.ekipGerek('duzenle'), async (req, res) => {
  try { const org = await ekipBul(req, res); if (!org) return; await egitimFormu(req, res, org); }
  catch (e) { req.flash('hata', e.message); res.redirect('/teams'); }
});
router.post('/:id/egitim', Y.ekipGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    const org = await ekipBul(req, res); if (!org) return;
    const uyeler = await EkipUyelik.find({ org: org._id, aktif: true }).populate('personel', 'aktif').lean();
    const izinli = new Set(uyeler.map(u => u.personel).filter(p => p && p.aktif !== false).map(p => String(p._id)));
    const secilen = [...new Set([].concat(req.body.kisi || []).map(String))].filter(id => izinli.has(id));
    const r = secilen.length ? await egitimOku(req.body, t, { _id: null }) : { hata: t.eg_bulk_pick };
    if (r.hata) { res.locals.hata = [r.hata]; return egitimFormu(req, res, org, req.body); }
    const var_ = new Set((await PersonelEgitim.find({ personel: { $in: secilen }, tur: r.alanlar.tur, tarih: r.alanlar.tarih, aktif: true }).select('personel').lean()).map(x => String(x.personel)));
    const yeni = secilen.filter(id => !var_.has(id));
    if (yeni.length) await PersonelEgitim.insertMany(yeni.map(id => ({ ...r.alanlar, personel: id })));
    req.flash('basarili', t.eg_bulk_saved(yeni.length, secilen.length - yeni.length));
    res.redirect('/teams/' + org._id + '#uyeler');
  } catch (e) { req.flash('hata', e.message); res.redirect('/teams/' + req.params.id); }
});

// ── Üyeler ───────────────────────────────────────────────────────────────────
router.post('/:id/members', Y.ekipGerek('yonet'), async (req, res) => {
  const t = res.locals.t;
  const org = await ekipBul(req, res); if (!org) return;
  try {
    if (!gecerliId(req.body.personel)) throw new Error(t.ekip_err_person);
    const p = await Personel.findById(req.body.personel).select('ad soyad aktif orgId').lean();
    if (!p) throw new Error(t.ekip_err_person);
    if (await EkipUyelik.exists({ org: org._id, personel: p._id, aktif: true })) throw new Error(t.ekip_err_dup(E.adSoyad(p)));
    await E.uyeKontrol(org, p);
    const gorevler = await E.gorevKontrol(org._id, liste(req.body.gorevler));
    const giris = D.tarihZorunlu(req.body.giris, t.ekip_f_entry, t);
    const u = await EkipUyelik.create({ org: org._id, personel: p._id, gorevler, giris });
    await D.yaz(req, { tur: 'ekip_uyelik', hedef: u._id, org: org._id, personel: p._id, islem: 'ekle', ozet: `${E.adSoyad(p)} (${new Date(giris).toISOString().slice(0, 10)})` });
    req.flash('basarili', t.ekip_member_added(E.adSoyad(p)));
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(geri(req, org));
});

router.post('/:id/members/:mid/yetkinlik', Y.ekipGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    const org = await ekipBul(req, res); if (!org) return;
    const u = gecerliId(req.params.mid) ? await EkipUyelik.findOne({ _id: req.params.mid, org: org._id, aktif: true }) : null;
    if (!u) throw new Error(t.ekip_err_member);
    u.yetkinlikler = liste(req.body.yetkinlikler).filter(r => require('../utils/operasyon').ROLLER.includes(r));
    await u.save();
    req.flash('basarili', t.ekip_skills_saved);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(`/teams/${req.params.id}#uyeler`);
});
router.post('/:id/members/:mid', Y.ekipGerek('yonet'), async (req, res) => {
  const t = res.locals.t;
  const org = await ekipBul(req, res); if (!org) return;
  try {
    const u = gecerliId(req.params.mid) ? await EkipUyelik.findOne({ _id: req.params.mid, org: org._id, aktif: true }) : null;
    if (!u) throw new Error(t.ekip_err_member);
    const aciklama = D.aciklamaOku(req.body.aciklama, t);
    const onceki = (u.gorevler || []).map(String).sort().join();
    u.gorevler = await E.gorevKontrol(org._id, liste(req.body.gorevler), u._id);
    await u.save();
    const adlar = (await EkipGorevi.find({ _id: { $in: u.gorevler } }).select('ad').lean()).map(g => g.ad).join(', ') || '—';
    if (onceki !== u.gorevler.map(String).sort().join()) await D.yaz(req, { tur: 'ekip_uyelik', hedef: u._id, org: org._id, personel: u.personel, islem: 'gorev', ozet: adlar, aciklama });
    req.flash('basarili', t.ekip_roles_saved);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(`/teams/${org._id}#uyeler`);
});

router.post('/:id/members/:mid/remove', Y.ekipGerek('yonet'), async (req, res) => {
  const t = res.locals.t;
  const org = await ekipBul(req, res); if (!org) return;
  try {
    const u = gecerliId(req.params.mid) ? await EkipUyelik.findOne({ _id: req.params.mid, org: org._id, aktif: true }) : null;
    if (!u) throw new Error(t.ekip_err_member);
    const aciklama = D.aciklamaOku(req.body.aciklama, t);
    const cikis = D.tarihZorunlu(req.body.cikis, t.ekip_f_exit, t);
    if (u.giris && cikis < new Date(u.giris)) throw new Error(t.ekip_err_dates);
    await EkipUyelik.updateOne({ _id: u._id }, { $set: { aktif: false, cikis } });
    await D.yaz(req, { tur: 'ekip_uyelik', hedef: u._id, org: org._id, personel: u.personel, islem: 'cikar', ozet: new Date(cikis).toISOString().slice(0, 10), aciklama });
    req.flash('basarili', t.ekip_member_removed);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(geri(req, org));
});

// ── Mentörler ────────────────────────────────────────────────────────────────
router.post('/:id/mentors', Y.ekipGerek('yonet'), async (req, res) => {
  const t = res.locals.t;
  const org = await ekipBul(req, res); if (!org) return;
  try {
    if (!gecerliId(req.body.personel)) throw new Error(t.ekip_err_person);
    const p = await Personel.findById(req.body.personel).select('ad soyad aktif').lean();
    if (!p) throw new Error(t.ekip_err_person);
    if (await EkipMentor.exists({ org: org._id, personel: p._id, aktif: true })) throw new Error(t.ekip_err_mentor_dup(E.adSoyad(p)));
    await E.mentorKontrol(org, p);
    const baslangic = D.tarihZorunlu(req.body.baslangic, t.ekip_f_mentor_start, t);
    const m = await EkipMentor.create({ org: org._id, personel: p._id, baslangic });
    await D.yaz(req, { tur: 'ekip_mentor', hedef: m._id, org: org._id, personel: p._id, islem: 'mentor_ekle', ozet: `${E.adSoyad(p)} (${new Date(baslangic).toISOString().slice(0, 10)})` });
    req.flash('basarili', t.ekip_mentor_added(E.adSoyad(p)));
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(`/teams/${org._id}#mentorler`);
});

router.post('/:id/mentors/:mid/remove', Y.ekipGerek('yonet'), async (req, res) => {
  const t = res.locals.t;
  const org = await ekipBul(req, res); if (!org) return;
  try {
    const m = gecerliId(req.params.mid) ? await EkipMentor.findOne({ _id: req.params.mid, org: org._id, aktif: true }) : null;
    if (!m) throw new Error(t.ekip_err_member);
    const aciklama = D.aciklamaOku(req.body.aciklama, t);
    const bitis = D.tarihZorunlu(req.body.bitis, t.ekip_f_mentor_end, t);
    if (m.baslangic && bitis < new Date(m.baslangic)) throw new Error(t.ekip_err_dates);
    await EkipMentor.updateOne({ _id: m._id }, { $set: { aktif: false, bitis } });
    await D.yaz(req, { tur: 'ekip_mentor', hedef: m._id, org: org._id, personel: m.personel, islem: 'mentor_cikar', ozet: new Date(bitis).toISOString().slice(0, 10), aciklama });
    req.flash('basarili', t.ekip_mentor_removed);
  } catch (e) { req.flash('hata', e.message); }
  res.redirect(`/teams/${org._id}#mentorler`);
});

// ── Harekât üssü talimatları (ekibin kendi metni) ve arama listesi ─────────
router.get('/:id/talimat', Y.ekipGerek('oku'), async (req, res) => {
  try {
    const org = await ekipBul(req, res); if (!org) return;
    const liste = [];
    for (const f of TalimatTanimlari) { const c = await Tal.cozumle(f, org._id); liste.push({ kod: f.kod, baslik: res.locals.t.opf[f.kod].ad, maddeler: c.maddeler, kaynak: c.kaynak }); }
    res.render('teams/talimat', { baslik: res.locals.t.tal_title, tabanUrl: `/teams/${org._id}/talimat`, geriUrl: `/teams/${org._id}`, kapsamAd: org.ad, ekipMi: true, liste, duzenle: Y.yeter(Y.ekipDuzeyi(req, org._id), 'duzenle') });
  } catch (e) { req.flash('hata', e.message); res.redirect('/teams'); }
});
router.post('/:id/talimat/:kod', Y.ekipGerek('duzenle'), async (req, res) => {
  try {
    const org = await ekipBul(req, res); if (!org) return;
    if (!TalimatTanimlari.some(f => f.kod === req.params.kod)) return res.redirect(`/teams/${org._id}/talimat`);
    if (req.body.islem === 'sifirla') await Tal.varsayilanaDon(req.params.kod, org._id);
    else await Tal.kaydet(req.params.kod, org._id, Tal.satirlardan(req.body.maddeler), req.session.user && req.session.user.ad);
    req.flash('basari', res.locals.t.tal_saved); res.redirect(`/teams/${org._id}/talimat#${req.params.kod}`);
  } catch (e) { req.flash('hata', e.message); res.redirect(`/teams/${req.params.id}/talimat`); }
});
router.get('/:id/arama', Y.ekipGerek('oku'), async (req, res) => {
  try {
    const org = await ekipBul(req, res); if (!org) return;
    const uyeler = await EkipUyelik.find({ org: org._id, aktif: true }).populate('personel', 'ad soyad telefon aktif').populate('gorevler', 'ad').lean();
    const liste = E.aramaSirala(uyeler.filter(u => u.personel && u.personel.aktif !== false));
    res.render('teams/arama', { baslik: res.locals.t.arama_title, org, liste, duzenle: Y.yeter(Y.ekipDuzeyi(req, org._id), 'duzenle') });
  } catch (e) { req.flash('hata', e.message); res.redirect('/teams'); }
});
router.post('/:id/arama', Y.ekipGerek('duzenle'), async (req, res) => {
  try {
    const org = await ekipBul(req, res); if (!org) return;
    const uyeler = await EkipUyelik.find({ org: org._id, aktif: true }).select('_id').lean();
    const idler = new Set(uyeler.map(u => String(u._id)));
    const bas = idler.has(String(req.body.baslatan)) ? String(req.body.baslatan) : '';
    for (const u of uyeler) {
      const id = String(u._id);
      await EkipUyelik.updateOne({ _id: u._id }, { $set: { aramaBaslatan: bas === id, aramaDahil: req.body[`dahil_${id}`] === '1', aramaGrup: String(req.body[`grup_${id}`] || '').trim().slice(0, 40), aramaSira: Math.max(0, Math.min(9999, parseInt(req.body[`sira_${id}`], 10) || 0)) } });
    }
    req.flash('basari', res.locals.t.arama_saved); res.redirect(`/teams/${org._id}/arama`);
  } catch (e) { req.flash('hata', e.message); res.redirect(`/teams/${req.params.id}/arama`); }
});

module.exports = router;
