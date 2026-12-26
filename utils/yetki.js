'use strict';
/**
 * Yetki katmanı (aşama 3B) — ekip kapsamlı.
 *
 * Kimlik: girişte yazılan kullanıcı adı, aktif bir personelin `kullaniciAdi` alanıyla eşleşirse o kişi tanınır.
 *   • Eşleşme yok → TAM yetki (geliştirme aşaması: giriş yalnız kullanıcı adıyladır, şifre/hesap yönetimi gelince değişecek).
 *   • Personel.rol = 'yonetici' → TAM yetki.
 *   • Diğerleri → yalnız ekip görevlerinden gelen yetki.
 * Ekip düzeyi (ekipler: { orgId: 'oku' | 'duzenle' | 'yonet' }):
 *   • Üyelik: ekip görevlerinin (EkipGorevi.yetki) en yükseği — yok→oku, duzenle→duzenle, yonet→yonet.
 *   • Mentörlük: en çok 'duzenle' (kayıt/dosya görür ve düzenler; pasife alamaz, TC göstermez, ekibi yönetemez).
 *   • oku: yalnız kendi ekip sayfasını görür; ekibin kişilerinin kayıtlarını görmez.
 * Kişi düzeyi: tam → yonet; kişi o kişinin ≥duzenle olduğum bir ekibinde üyeyse ekip düzeyi; kendi kaydı → oku; yoksa yok.
 *   oku: yalnız görüntüler · duzenle: düzenler, belge/KKD/akreditasyon kaydı ekler · yonet: ayrıca pasife alır, TC/pasaport gösterir.
 */
const mongoose = require('mongoose');
const Personel = require('../models/Personel');
const EkipUyelik = require('../models/EkipUyelik');
const EkipMentor = require('../models/EkipMentor');
const Akreditasyon = require('../models/Akreditasyon');

const SIRA = { oku: 1, duzenle: 2, yonet: 3 };
const GOREV_DUZEYI = { yok: 'oku', duzenle: 'duzenle', yonet: 'yonet' };
const yeter = (sahip, gereken) => (SIRA[sahip] || 0) >= (SIRA[gereken] || 99);
const enYuksek = (a, b) => ((SIRA[a] || 0) >= (SIRA[b] || 0) ? a : b);

/** Saf hesap: üyelikler [{org, gorevler:[{yetki}]}], mentörlükler [{org}] → { orgId: düzey } */
function ekipDuzeyleri(uyelikler, mentorlar) {
  const m = {};
  for (const u of uyelikler || []) {
    let d = 'oku';
    for (const g of u.gorevler || []) d = enYuksek(d, GOREV_DUZEYI[(g && g.yetki) || 'yok'] || 'oku');
    const k = String(u.org && u.org._id ? u.org._id : u.org);
    m[k] = enYuksek(m[k], d);
  }
  for (const x of mentorlar || []) {
    const k = String(x.org && x.org._id ? x.org._id : x.org);
    m[k] = enYuksek(m[k], 'duzenle');
  }
  return m;
}
/** Saf hesap: ≥ gerekli düzeyde olduğum ekipler */
const ekipIdleri = (ekipler, en = 'duzenle') => Object.keys(ekipler || {}).filter(k => yeter(ekipler[k], en));

async function coz(user) {
  if (!user) return { tam: false, personel: null, ekipler: {} };
  const ad = String(user.kullanici || user.ad || '').trim().toLowerCase();
  const p = ad ? await Personel.findOne({ kullaniciAdi: ad, aktif: true }).select('_id rol').lean() : null;
  if (!p) return { tam: true, personel: null, ekipler: {} };
  if (p.rol === 'yonetici') return { tam: true, personel: p._id, ekipler: {} };
  const [uyelikler, mentorlar] = await Promise.all([
    EkipUyelik.find({ personel: p._id, aktif: true }).populate('gorevler', 'yetki').select('org gorevler').lean(),
    EkipMentor.find({ personel: p._id, aktif: true }).select('org').lean(),
  ]);
  return { tam: false, personel: p._id, ekipler: ekipDuzeyleri(uyelikler, mentorlar) };
}

/** Her istekte req.yetki ve res.locals.yetki'yi kurar. Hata olursa yetki verilmez (kapalı başarısızlık). */
async function yukle(req, res, next) {
  try { req.yetki = await coz(req.session && req.session.user); }
  catch (e) { req.yetki = { tam: false, personel: null, ekipler: {}, hata: true }; }
  res.locals.yetki = req.yetki;
  res.locals.yeter = yeter;   // görünümlerde: yeter(duzey, 'duzenle')
  next();
}

/** Bir kişi üzerindeki düzeyim: 'yonet' | 'duzenle' | 'oku' | null */
async function kisiDuzeyi(req, kisiId) {
  const y = req.yetki || {};
  if (y.tam) return 'yonet';
  if (!mongoose.isValidObjectId(kisiId)) return null;
  let d = y.personel && String(y.personel) === String(kisiId) ? 'oku' : null;
  const orgler = ekipIdleri(y.ekipler, 'duzenle');
  if (orgler.length) {
    const uyelikler = await EkipUyelik.find({ personel: kisiId, aktif: true, org: { $in: orgler } }).select('org').lean();
    for (const u of uyelikler) d = enYuksek(d, y.ekipler[String(u.org)]);
  }
  return d;
}
/** Listeler için: tam ise null (süzgeç yok), değilse görebileceğim kişi kimlikleri */
async function kapsamKisiler(req) {
  const y = req.yetki || {};
  if (y.tam) return null;
  const orgler = ekipIdleri(y.ekipler, 'duzenle');
  const ids = orgler.length ? await EkipUyelik.find({ aktif: true, org: { $in: orgler } }).distinct('personel') : [];
  if (y.personel) ids.push(y.personel);
  return ids;
}
/** Bir ekip üzerindeki düzeyim */
const ekipDuzeyi = (req, orgId) => { const y = req.yetki || {}; return y.tam ? 'yonet' : (y.ekipler || {})[String(orgId)] || null; };

function red(req, res, json, mesaj) {
  if (json) return res.status(403).json({ hata: mesaj });
  req.flash('hata', mesaj);
  return res.redirect(req.get('referer') && !/\/(new|edit)$/.test(req.path) ? req.get('referer') : '/');
}
/** Kişi rotaları (:id = personel) için koruma */
const kisiGerek = (gereken, { json = false } = {}) => async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();   // ilgili rota kendi geçersiz-kimlik davranışını uygular
    const d = await kisiDuzeyi(req, req.params.id);
    if (d && yeter(d, gereken)) return next();
    return red(req, res, json, res.locals.t.yetki_err);
  } catch (e) { return next(e); }
};
/** Ekip rotaları (:id = alt birim) için koruma */
const ekipGerek = (gereken) => (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return next();
  const d = ekipDuzeyi(req, req.params.id);
  if (d && yeter(d, gereken)) return next();
  return red(req, res, false, res.locals.t.yetki_err);
};
/** Yalnız tam yetkili */
const tamGerek = (req, res, next) => {
  if (req.yetki && req.yetki.tam) return next();
  return red(req, res, false, res.locals.t.yetki_err);
};

/** Akreditasyon rotaları: ekip akreditasyonunu ekipte 'yonet' düzeyi, kişi akreditasyonunu kişide 'duzenle' düzeyi olan düzenler; durum değişikliği ve pasife alma ikisinde de 'yonet' ister. */
const AKR_GEREK = { oku: { ekip: 'oku', kisi: 'oku' }, duzenle: { ekip: 'yonet', kisi: 'duzenle' }, yonet: { ekip: 'yonet', kisi: 'yonet' } };
async function akrIzinli(req, hedef, orgId, kisiId, islem) {
  const d = hedef === 'ekip' ? ekipDuzeyi(req, orgId) : await kisiDuzeyi(req, kisiId);
  return !!(d && yeter(d, AKR_GEREK[islem][hedef]));
}
/** :id = akreditasyon kaydı */
const akrGerek = (islem) => async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const a = await Akreditasyon.findById(req.params.id).select('hedef org personel').lean();
    if (!a) return next();
    if (await akrIzinli(req, a.hedef, a.org, a.personel, islem)) return next();
    return red(req, res, false, res.locals.t.yetki_err);
  } catch (e) { return next(e); }
};
/** Yeni kayıt: hedef ?ekip= / ?kisi= (GET) ya da gövdede (POST; multer'dan sonra) gelir */
const akrHedefGerek = (islem) => async (req, res, next) => {
  try {
    const src = req.method === 'GET' ? req.query : (req.body || {});
    if (mongoose.isValidObjectId(src.ekip)) { if (await akrIzinli(req, 'ekip', src.ekip, null, islem)) return next(); }
    else if (mongoose.isValidObjectId(src.kisi)) { if (await akrIzinli(req, 'kisi', null, src.kisi, islem)) return next(); }
    else return next();   // hedef yok: rota kendi yönlendirmesini yapar
    return red(req, res, false, res.locals.t.yetki_err);
  } catch (e) { return next(e); }
};

module.exports = { akrGerek, akrHedefGerek, SIRA, yeter, enYuksek, ekipDuzeyleri, ekipIdleri, coz, yukle, kisiDuzeyi, kapsamKisiler, ekipDuzeyi, kisiGerek, ekipGerek, tamGerek };
