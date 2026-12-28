'use strict';
/**
 * Personel (aşama 1): /personnel
 *   GET /                liste (arama, birim, tür, durum)    GET /new, POST /   yeni
 *   GET /:id             detay                               GET /:id/edit, PUT /:id   düzenle
 *   POST /:id/status     pasife al / aktif yap               GET /:id/tc, /:id/passport   şifreli alanı göster (JSON)
 * TC kimlik ve pasaport no şifreli saklanır; listelerde maskeli görünür, tam hâli yalnız "göster" ile açılır ve günlüğe yazılır.
 */
const express = require('express');
const mongoose = require('mongoose');
const Organization = require('../models/Organization');
const Personel = require('../models/Personel');
const BelgeTuru = require('../models/BelgeTuru');
const PersonelBelge = require('../models/PersonelBelge');
const Ayar = require('../models/Ayar');
const KkdZimmet = require('../models/KkdZimmet');
const Akreditasyon = require('../models/Akreditasyon');
const EkipUyelik = require('../models/EkipUyelik');
const EkipMentor = require('../models/EkipMentor');
const EgitimTuru = require('../models/EgitimTuru');
const PersonelEgitim = require('../models/PersonelEgitim');
const Eg = require('../utils/egitim');
const A = require('../utils/akreditasyon');
const B = require('../utils/belge');
const G = require('../utils/gizli');

const Y = require('../utils/yetki');
const SR = require('../utils/siralama');
const RK = require('../utils/renk');
const EkipGorevi = require('../models/EkipGorevi');
const router = express.Router();
const LIMIT = 30;
const metin = (v, n = 300) => String(v || '').trim().slice(0, n);
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tarih = (v) => {
  const s = String(v || '').trim(); if (!s) return null;
  let m = s.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})$/);
  const d = m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : new Date(s);
  return isNaN(d) ? undefined : d;
};
const orgSecenekleri = () => Organization.find({ kademe: { $in: ['ake', 'alt_birim'] }, aktif: true }).select('ad slug').sort('ad').lean();
const log = (req, ne, id) => console.log(`[personel] ${new Date().toISOString()} kullanıcı=${(req.session.user || {}).kullanici || '?'} ${ne} id=${id}`);

/** "Ad; GG.AA.YYYY" satırlarını ehliyet listesine çevirir. Hata varsa { hata } döner. */
function ehliyetOku(text, t) {
  const out = [];
  for (const satir of String(text || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean)) {
    const [ad, tr] = satir.split(';').map(x => x.trim());
    const d = tr ? tarih(tr) : null;
    if (d === undefined) return { hata: t.pers_err_date(satir) };
    out.push({ ad: ad.slice(0, 100), gecerlilik: d });
  }
  return { liste: out };
}
const ehliyetYaz = (list) => (list || []).map(e => e.ad + (e.gecerlilik ? '; ' + new Date(e.gecerlilik).toISOString().slice(0, 10) : '')).join('\n');

/** Formu doğrular ve belge alanlarını üretir. mevcut = düzenlemede kayıt. */
async function oku(b, t, mevcut) {
  const a = {
    ad: metin(b.ad, 100), soyad: metin(b.soyad, 100),
    tur: Personel.TURLER.includes(b.tur) ? b.tur : 'ic',
    sektor: Personel.SEKTORLER.includes(b.sektor) ? b.sektor : 'kamu',
    calistigiYer: metin(b.calistigiYer, 200), yedek: b.yedek === 'on',
    kanGrubu: Personel.KAN_GRUPLARI.includes(b.kanGrubu) ? b.kanGrubu : '',
    telsizCagriKodu: metin(b.telsizCagriKodu, 20).toLocaleUpperCase('en-US').replace(/\s+/g, ''),
    telefon: metin(b.telefon, 40), eposta: metin(b.eposta, 150), adres: metin(b.adres, 500),
    unvan: metin(b.unvan, 100), ogrenim: Personel.OGRENIM.includes(b.ogrenim) ? b.ogrenim : '',
    ilDegisikligi: ['evet', 'hayir'].includes(b.ilDegisikligi) ? b.ilDegisikligi : '',
    notlar: metin(b.notlar, 1000),
    acilKisi: { ad: metin(b.acilAd, 100), yakinlik: metin(b.acilYakinlik, 50), telefon: metin(b.acilTelefon, 40) },
  };
  if (!a.ad || !a.soyad) return { hata: t.pers_err_name };
  if (a.telsizCagriKodu && !/^[A-Z0-9]{3,12}(\/[A-Z0-9]{1,6})?$/.test(a.telsizCagriKodu)) return { hata: t.pers_err_callsign };
  const dt = tarih(b.dogumTarihi); if (dt === undefined) return { hata: t.pers_err_date(b.dogumTarihi) }; a.dogumTarihi = dt;

  a.orgId = null;
  if (b.orgId) {
    const org = await Organization.findOne({ _id: mongoose.isValidObjectId(b.orgId) ? b.orgId : null, kademe: { $in: ['ake', 'alt_birim'] }, aktif: true }).select('_id').lean();
    if (!org) return { hata: t.pers_err_org };
    a.orgId = org._id;
  }
  if (a.tur === 'ic' && !a.orgId) return { hata: t.pers_err_org_required };

  const eh = ehliyetOku(b.ehliyetler, t); if (eh.hata) return { hata: eh.hata }; a.ehliyetler = eh.liste;

  // Hesap
  const ka = metin(b.kullaniciAdi, 60).toLowerCase();
  if (ka) {
    if (!/^[a-z0-9._-]{3,}$/.test(ka)) return { hata: t.pers_err_username };
    if (await Personel.exists({ kullaniciAdi: ka, ...(mevcut ? { _id: { $ne: mevcut._id } } : {}) })) return { hata: t.pers_err_username_dup };
  }
  a.kullaniciAdi = ka || undefined;

  // TC (boş: değiştirme · "-": sil)
  const tc = metin(b.tc, 20).replace(/\s/g, '');
  if (tc === '-') { a.tcSifreli = ''; a.tcHmac = ''; a.tcMaske = ''; }
  else if (tc) {
    if (!G.tcGecerli(tc)) return { hata: t.pers_err_tc };
    if (!G.hazir()) return { hata: t.pers_err_key };
    const h = G.izle(tc);
    const dup = await Personel.findOne({ tcHmac: h, ...(mevcut ? { _id: { $ne: mevcut._id } } : {}) }).select('ad soyad').lean();
    if (dup) return { hata: t.pers_err_tc_dup(`${dup.ad} ${dup.soyad}`) };
    Object.assign(a, { tcSifreli: G.sifrele(tc), tcHmac: h, tcMaske: G.maske(tc) });
  }
  // Pasaport
  const pn = metin(b.pasaportNo, 30).replace(/\s/g, '');
  const pg = tarih(b.pasaportGecerlilik); if (pg === undefined) return { hata: t.pers_err_date(b.pasaportGecerlilik) };
  a['pasaport.tur'] = metin(b.pasaportTur, 40); a['pasaport.gecerlilik'] = pg;
  if (pn === '-') { a['pasaport.noSifreli'] = ''; a['pasaport.noMaske'] = ''; }
  else if (pn) {
    if (!G.hazir()) return { hata: t.pers_err_key };
    a['pasaport.noSifreli'] = G.sifrele(pn); a['pasaport.noMaske'] = G.maske(pn);
  }
  return { alanlar: a };
}

async function formVerisi(haric) {
  return { orglar: await orgSecenekleri(), P: Personel, ehliyetYaz, anahtarVar: G.hazir() };
}

/** Sistem yöneticisi işareti yalnız tam yetkili tarafından değişir. Kendi kullanıcı adını yönetici işaretlemeden bağlayarak kendini kilitleyemez. */
function rolBelirle(req, a, t, mevcut) {
  if (!(req.yetki && req.yetki.tam)) return null;
  a.rol = req.body.sistemYoneticisi === '1' ? 'yonetici' : 'uye';
  const ben = String((req.session.user && (req.session.user.kullanici || req.session.user.ad)) || '').toLowerCase();
  if (a.kullaniciAdi && a.kullaniciAdi === ben && a.rol !== 'yonetici') return t.yetki_err_self;
  return null;
}

router.get('/', async (req, res) => {
  try {
    const f = { q: metin(req.query.q, 100), org: metin(req.query.org, 30), tur: metin(req.query.tur, 5), durum: metin(req.query.durum, 8) || 'aktif', yedek: metin(req.query.yedek, 2) };
    const sorgu = {};
    if (f.q) {
      const re = new RegExp(esc(f.q), 'i');
      const or = [{ ad: re }, { soyad: re }, { unvan: re }, { telefon: re }, { calistigiYer: re }, { kullaniciAdi: re }];
      const parcalar = f.q.split(/\s+/);
      if (parcalar.length > 1) or.push({ $and: parcalar.map(p => ({ $or: [{ ad: new RegExp(esc(p), 'i') }, { soyad: new RegExp(esc(p), 'i') }] })) });
      if (/^\d{11}$/.test(f.q) && G.hazir()) or.push({ tcHmac: G.izle(f.q) });
      sorgu.$or = or;
    }
    const kapsam = await Y.kapsamKisiler(req);   // null = tam yetki
    if (kapsam) sorgu._id = { $in: kapsam };
    if (mongoose.isValidObjectId(f.org)) sorgu.orgId = f.org;
    if (Personel.TURLER.includes(f.tur)) sorgu.tur = f.tur;
    if (f.durum === 'aktif') sorgu.aktif = true; else if (f.durum === 'pasif') sorgu.aktif = false;
    if (f.yedek === '1') sorgu.yedek = true;
    const sayfa = Math.max(1, parseInt(req.query.sayfa) || 1);
    const t = res.locals.t;
    const SIRA = {   // sütun → sıralama değeri (başlığa tıklanınca tüm kayıtlar üzerinden, sunucuda)
      ad: x => `${x.ad} ${x.soyad}`, unvan: x => x.unvan, org: x => (x.orgId ? x.orgId.ad : x.calistigiYer),
      tur: x => `${t['pers_type_' + x.tur] || ''} · ${t['pers_sector_' + x.sektor] || ''}`, telefon: x => x.telefon,
    };
    const sr = SR.oku(req.query, SIRA);
    SR.goruntuye(res, sr);
    const getir = async () => {
      if (!sr) return Personel.find(sorgu).populate('orgId', 'ad slug').sort('ad soyad').collation({ locale: 'tr' }).skip((sayfa - 1) * LIMIT).limit(LIMIT).lean();
      const hafif = await Personel.find(sorgu).select('ad soyad unvan orgId calistigiYer tur sektor telefon').populate('orgId', 'ad').sort('ad soyad').collation({ locale: 'tr' }).lean();
      const { idler } = SR.sayfaIdleri(hafif, SIRA[sr.alan], sr, sayfa, LIMIT);
      return SR.idSirasinaDiz(await Personel.find({ _id: { $in: idler } }).populate('orgId', 'ad slug').lean(), idler);
    };
    const [toplam, liste, orglar] = await Promise.all([Personel.countDocuments(sorgu), getir(), orgSecenekleri()]);
    // Üyesi olduğu ekipler (alt birimler): listede her ekip için bir renkli nokta
    const uyelikler = liste.length ? await EkipUyelik.find({ personel: { $in: liste.map(x => x._id) }, aktif: true }).populate('org', 'ad kisaAd renk').lean() : [];
    const ekipler = {};
    uyelikler.forEach(u => { if (u.org) (ekipler[String(u.personel)] = ekipler[String(u.personel)] || []).push({ ad: u.org.kisaAd || u.org.ad, renk: RK.rengi(u.org) }); });
    Object.values(ekipler).forEach(a => a.sort((p, q) => p.ad.localeCompare(q.ad, 'tr')));
    res.render('personnel/list', { baslik: res.locals.t.pers_title, ekipler, liste, toplam, sayfa, sayfaSayisi: Math.max(1, Math.ceil(toplam / LIMIT)), filtre: f, orglar });
  } catch (e) { req.flash('hata', e.message); res.redirect('/'); }
});

router.get('/new', Y.tamGerek, async (req, res) => {
  res.render('personnel/form', { baslik: res.locals.t.pers_new, p: null, ...(await formVerisi()) });
});

router.post('/', Y.tamGerek, async (req, res) => {
  const t = res.locals.t;
  try {
    const r = await oku(req.body, t, null);
    if (r.hata) { res.locals.hata = [r.hata]; return res.render('personnel/form', { baslik: t.pers_new, p: null, ham: req.body, ...(await formVerisi()) }); }
    const rolHata = rolBelirle(req, r.alanlar, t, null);
    if (rolHata) { res.locals.hata = [rolHata]; return res.render('personnel/form', { baslik: t.pers_new, p: null, ham: req.body, ...(await formVerisi()) }); }
    const p = await Personel.create(r.alanlar);
    req.flash('basarili', t.pers_created(`${p.ad} ${p.soyad}`));
    res.redirect('/personnel/' + p._id);
  } catch (e) { req.flash('hata', e.message); res.redirect('/personnel/new'); }
});

router.get('/:id', Y.kisiGerek('oku'), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.redirect('/personnel');
  const p = await Personel.findById(req.params.id).populate('orgId', 'ad slug').lean();
  if (!p) return res.redirect('/personnel');
  const [turler, belgeler0, uyariGun, zimmetler, akrler, uyelikler, mentorluklar, akrUyariGun, egitimTurleri, egitimKayitlari] = await Promise.all([
    BelgeTuru.find({ aktif: true, ...(p.tur === 'dis' ? { dis: true } : { ic: true }) }).sort({ sira: 1, ad: 1 }).lean(),
    PersonelBelge.find({ personel: p._id, aktif: true }).sort('-createdAt').lean(),
    Ayar.al('belgeUyariGun', Ayar.VARSAYILAN.belgeUyariGun),
    KkdZimmet.find({ personel: p._id, aktif: true, iadeTarihi: null }).populate('kalem', 'ad').lean(),
    Akreditasyon.find({ hedef: 'kisi', personel: p._id, aktif: true }).populate('hizmetAlani', 'ad duzeyler egitimDenetimi').sort('-baslangic').lean(),
    EkipUyelik.find({ personel: p._id, aktif: true }).populate('org', 'ad').populate('gorevler', 'ad').lean(),
    EkipMentor.find({ personel: p._id, aktif: true }).populate('org', 'ad').lean(),
    Ayar.al('akrUyariGun', Ayar.VARSAYILAN.akrUyariGun),
    EgitimTuru.find({ aktif: true }).populate('belgeTuru', 'ad').sort({ sira: 1, ad: 1 }).lean(),
    PersonelEgitim.find({ personel: p._id, aktif: true }).sort('-tarih').lean(),
  ]);
  // Eğitim kayıtları, türü bir belge türüne bağlıysa belge kontrol listesinde o belgenin karşılığı sayılır
  const eTurMap = new Map(egitimTurleri.map(x => [String(x._id), x]));
  const belgeler = [...belgeler0, ...Eg.belgeKayitlari(egitimKayitlari, eTurMap)];
  const gerekli = Eg.gerekliHarita(akrler);
  const egitim = Eg.ozet(egitimTurleri, egitimKayitlari, gerekli, p.tur !== 'dis', Number(uyariGun) || 60);
  const ek = [...new Set(belgeler.map(b => String(b.tur)))].filter(id => !turler.some(x => String(x._id) === id));   // pasife alınmış / bu personele uygulanmayan türlerin kayıtları da görünsün
  if (ek.length) turler.push(...await BelgeTuru.find({ _id: { $in: ek } }).lean());
  // Ekip üyelikleri: ekibin yerli akreditasyonu (hizmet alanı · düzey) ve ekibe ekleme/çıkarma için gerekenler
  const ekipIdler = uyelikler.map(u => u.org && u.org._id).filter(Boolean);
  const ekipAkrler = ekipIdler.length ? await Akreditasyon.find({ hedef: 'ekip', org: { $in: ekipIdler }, aktif: true, durum: { $in: ['aktif', 'askida'] } }).populate('hizmetAlani', 'ad').lean() : [];
  const ekipAkr = {}; ekipAkrler.forEach(a => { ekipAkr[String(a.org)] = a; });
  const yonetilen = req.yetki && req.yetki.tam ? null : Y.ekipIdleri((req.yetki || {}).ekipler, 'yonet');
  const uyeOlunan = new Set(ekipIdler.map(String));
  const aday = await Organization.find({ kademe: 'alt_birim', aktif: true, ...(yonetilen ? { _id: { $in: yonetilen } } : {}) }).select('ad slug ust').populate('ust', 'ad').sort('slug').lean();
  const adayAkr = aday.length ? await Akreditasyon.find({ hedef: 'ekip', org: { $in: aday.map(x => x._id) }, aktif: true, durum: { $in: ['aktif', 'askida'] } }).populate('hizmetAlani', 'ad').lean() : [];
  const adayAkrHarita = {}; adayAkr.forEach(a => { adayAkrHarita[String(a.org)] = a; });
  const ekipSecenek = aday.filter(x => !uyeOlunan.has(String(x._id))).map(x => ({ _id: x._id, ad: x.ad, ust: x.ust && x.ust.ad, akr: adayAkrHarita[String(x._id)] || null }));
  const ekipGorevleri = ekipSecenek.length ? await EkipGorevi.find({ aktif: true }).sort({ sira: 1, ad: 1 }).select('ad').lean() : [];
  const yonetebilir = u => !!(req.yetki && (req.yetki.tam || (yonetilen || []).includes(String(u.org._id))));
  res.render('personnel/detail', { baslik: `${p.ad} ${p.soyad}`, p, P: Personel, ekipAkr, ekipSecenek, ekipGorevleri, yonetebilir, belge: B.ozet(turler, belgeler, Number(uyariGun) || 60), egitim, egitimSatirlari: egitim.satirlar.filter(s => s.zorunlu || s.akr.length || s.kayitlar.length), zimmetler, akrler: akrler.map(a => ({ a, g: A.gorunen(a, Number(akrUyariGun) || 90) })), uyelikler, mentorluklar, duzey: await Y.kisiDuzeyi(req, p._id) });
});

router.get('/:id/edit', Y.kisiGerek('duzenle'), async (req, res) => {
  const p = await Personel.findById(req.params.id).lean();
  if (!p) return res.redirect('/personnel');
  res.render('personnel/form', { baslik: res.locals.t.pers_edit, p, ...(await formVerisi(p._id)) });
});

router.put('/:id', Y.kisiGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    const p = await Personel.findById(req.params.id);
    if (!p) return res.redirect('/personnel');
    const r = await oku(req.body, t, p);
    if (r.hata) { res.locals.hata = [r.hata]; return res.render('personnel/form', { baslik: t.pers_edit, p: p.toObject(), ham: req.body, ...(await formVerisi(p._id)) }); }
    const a = r.alanlar; const kaldir = {};
    const rolHata = rolBelirle(req, a, t, p);
    if (rolHata) { res.locals.hata = [rolHata]; return res.render('personnel/form', { baslik: t.pers_edit, p: p.toObject(), ham: req.body, ...(await formVerisi(p._id)) }); }
    if (a.kullaniciAdi === undefined) { delete a.kullaniciAdi; kaldir.kullaniciAdi = 1; }
    await Personel.updateOne({ _id: p._id }, { $set: a, ...(Object.keys(kaldir).length ? { $unset: kaldir } : {}) });
    req.flash('basarili', t.pers_saved);
    res.redirect('/personnel/' + p._id);
  } catch (e) { req.flash('hata', e.message); res.redirect('/personnel/' + req.params.id + '/edit'); }
});

router.post('/:id/status', Y.kisiGerek('yonet'), async (req, res) => {
  const p = await Personel.findById(req.params.id);
  if (p) { p.aktif = !p.aktif; await p.save(); req.flash('basarili', res.locals.t.pers_status_changed(`${p.ad} ${p.soyad}`, p.aktif)); }
  res.redirect('/personnel/' + req.params.id);
});

// Şifreli alanı göster — yalnız bilinçli tıklama; erişim günlüğe yazılır. (Roller geldiğinde yetkiye bağlanacak.)
async function goster(req, res, alan) {
  try {
    const p = await Personel.findById(req.params.id).select(alan).lean();
    if (!p) return res.status(404).json({ hata: res.locals.t.pers_not_found });
    const sifreli = alan === 'tcSifreli' ? p.tcSifreli : (p.pasaport || {}).noSifreli;
    log(req, 'göster:' + alan, req.params.id);
    res.json({ deger: sifreli ? G.coz(sifreli) : '' });
  } catch (e) { res.status(500).json({ hata: e.kod === 'ANAHTAR_YOK' ? res.locals.t.pers_err_key : e.message }); }
}
router.get('/:id/tc', Y.kisiGerek('yonet', { json: true }), (req, res) => goster(req, res, 'tcSifreli'));
router.get('/:id/passport', Y.kisiGerek('yonet', { json: true }), (req, res) => goster(req, res, 'pasaport.noSifreli'));

router._oku = oku;   // test için
router._rolBelirle = rolBelirle;
module.exports = router;
