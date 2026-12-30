'use strict';
/**
 * Operasyon Takibi — /operations
 *   GET  /                          operasyon listesi (görünür ekipler)
 *   GET  /new   POST /              yeni operasyon (ekipte en az 'duzenle')
 *   GET  /:id  → /:id/s/genel       operasyon sayfası: solda seçilen iş (düzenleme/çıktı), sağda sıralı süreç listesi
 *   GET  /:id/s/:oge                oge: genel | cagri | katilim | kadro | ceride | formlar
 *   POST /:id/cagri/yukle           arama listesini ekibin aktif üyelerinden yükle (eksikleri ekler)
 *   POST /:id/cagri/kaydet          arama sonucu (alan=cagri) ya da geliş saati (alan=katilim) kaydet   POST /:id/cagri/:rid/remove
 *   GET  /:id/cagri/pdf             ?tur=arama|katilim&bos=1&logo=1
 *   POST /:id                       genel bilgileri güncelle      POST /:id/archive   pasife al
 *   POST /:id/ceride                görev ceridesi saatlerini kaydet
 *   POST /:id/kadro                 kadroya ekle                  POST /:id/kadro/:kid/remove   kadrodan çıkar
 *   POST /:id/forms                 form başlat (kod, kayıt adı; tek seferlik formda mevcut açılır)
 *   GET  /:id/forms/:fid            formu doldur                  POST /:id/forms/:fid  kaydet   POST /:id/forms/:fid/remove  pasife al
 *   GET  /:id/forms/:fid/pdf        dolu çıktı (?logo=1 → AKE logosu silik arka plan)
 *   GET  /:id/blank/:kod/pdf        boş çıktı (?logo=1)
 * AFAD formlarının görünümü değişmez: orijinal şablon PDF'ine yalnız değerler yazılır (utils/formlar).
 * Yetki: ekipte 'oku' görür ve çıktı alır; 'duzenle' (Ekip Lideri) kaydeder.
 */
const express = require('express');
const mongoose = require('mongoose');
const Operasyon = require('../models/Operasyon');
const OperasyonForm = require('../models/OperasyonForm');
const Organization = require('../models/Organization');
const EkipUyelik = require('../models/EkipUyelik');
const Y = require('../utils/yetki');
const O = require('../utils/operasyon');
const F = require('../utils/formlar/tanim');
const PDF = require('../utils/formlar/pdf');
const { birimLogosu } = require('../utils/formlar/logo');
const Talimat = require('../utils/talimat');
const Ekip = require('../utils/ekip');
/** AFAD ile ilgisi olmayan belgelerin başlığı: AKE logosu + ekip adı (filigran seçiminden bağımsız) */
const antetVer = async op => ({ logo: await birimLogosu(op.ekip), ad: op.ekipAdi || '' });
const Liste = require('../utils/formlar/liste');
const Personel = require('../models/Personel');
const Konum = require('../models/Konum');
const Akreditasyon = require('../models/Akreditasyon');
const HizmetAlani = require('../models/HizmetAlani');

const router = express.Router();

/** Form önceden doldurma kaynağı: operasyon bilgisi + kadro sayısı, ekibin deposu (adres/GPS), akreditasyon düzeyine göre ekip türü, irtibat kişileri (kadrodaki lider / yardımcısı) */
async function ekKaynak(op) {
  const k = O.formKaynagi(op);
  try {
    k.kisiSayisi = (op.kadro || []).length;
    const ekip = await Organization.findById(op.ekip).select('ust').lean();
    const orglar = [op.ekip, ekip && ekip.ust].filter(Boolean);
    const depolar = await Konum.find({ tip: 'depo', aktif: true, orgId: { $in: orglar } }).sort({ createdAt: 1 }).lean();
    // önce ekibin kendi deposu, yoksa bağlı AKE'nin deposu; GPS'i olan tercih edilir
    const sirali = depolar.sort((a, b) => (String(a.orgId) === String(op.ekip) ? 0 : 1) - (String(b.orgId) === String(op.ekip) ? 0 : 1) || (!!b.enlem - !!a.enlem));
    if (sirali[0]) k.depo = { adres: sirali[0].adres || '', enlem: sirali[0].enlem || '', boylam: sirali[0].boylam || '' };
    // ekip türü: ekibin yürürlükteki akreditasyon düzeyi hafif/orta/ağır ise o; yoksa temel
    const akr = await Akreditasyon.findOne({ hedef: 'ekip', org: op.ekip, aktif: { $ne: false }, durum: 'aktif' }).sort({ bitis: -1 }).lean();
    const d = ((akr && akr.duzey) || '').toLocaleLowerCase('tr-TR');
    k.ekipTuru = d.startsWith('hafif') ? 'hafif' : d.startsWith('orta') ? 'orta' : d.startsWith('ağır') || d.startsWith('agir') ? 'agir' : 'temel';
    // irtibat: kadroda Ekip Lideri rolü olan, sonra Lider Yardımcısı
    const kisiler = await Personel.find({ _id: { $in: op.kadro.map(x => x.personel) } }).select('ad soyad telefon telsizCagriKodu').lean();
    const h = new Map(kisiler.map(x => [String(x._id), x]));
    const bul = rol => { const s = op.kadro.find(x => O.kadroRolleri(x).includes(rol)); const p = s && h.get(String(s.personel)); return p ? { ad: `${p.ad} ${p.soyad}`.trim(), tel: p.telefon || '', cagri: s.telsizKodu || p.telsizCagriKodu || '' } : null; };
    k.irt1 = bul('ekip_lideri'); k.irt2 = bul('lider_yardimcisi');
  } catch (e) { /* kaynak bilgileri yoksa form boş açılır */ }
  return k;
}
const gecerliId = id => mongoose.isValidObjectId(id);
const tr = v => String(v == null ? '' : v);
const tarihGir = v => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };
/** <input type="datetime-local"> değeri (yerel saat) */
const yerelDeger = d => { if (!d) return ''; const x = new Date(d); const i = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${i(x.getMonth() + 1)}-${i(x.getDate())}T${i(x.getHours())}:${i(x.getMinutes())}`; };

/** :id = operasyon; yetkiyi ekip düzeyine göre denetler ve req.op'a yükler */
const opGerek = (gereken) => async (req, res, next) => {
  try {
    if (!gecerliId(req.params.id)) return res.redirect('/operations');
    const op = await Operasyon.findById(req.params.id);
    if (!op) return res.redirect('/operations');
    const d = Y.ekipDuzeyi(req, op.ekip);
    if (!(d && Y.yeter(d, gereken))) { req.flash('hata', res.locals.t.yetki_err); return res.redirect('/operations'); }
    req.op = op; req.duzey = d; next();
  } catch (e) { next(e); }
};
const kim = req => (req.session && req.session.user && req.session.user.ad) || '';
const git = (res, id, sekme) => res.redirect(!sekme || sekme === 'formlar' ? `/operations/${id}/s/genel` : sekme.startsWith('b/') ? `/operations/${id}/${sekme}` : `/operations/${id}/s/${sekme}`);

async function ekipSecenekleri(req, en) {
  const ids = req.yetki.tam ? null : Y.ekipIdleri(req.yetki.ekipler, en);
  return Organization.find({ kademe: 'alt_birim', aktif: true, ...(ids ? { _id: { $in: ids } } : {}) }).select('ad slug').sort('slug').lean();
}

/** ekip (alt birim) → { ekipKodu, ekipNo } ; ekip no = bağlı AKE'nin kısa adı */
async function kimlikHaritasi(ekipler) {
  const hepsi = await Organization.find().select('ad kisaAd kademe ust').lean();
  const map = new Map(hepsi.map(o => [String(o._id), o]));
  const out = {};
  for (const e of ekipler) out[String(e._id)] = O.ekipKimligi(map.get(String(e._id)), map);
  return out;
}

router.get('/', async (req, res) => {
  try {
    const ids = req.yetki.tam ? null : Y.ekipIdleri(req.yetki.ekipler, 'oku');
    const liste = await Operasyon.find({ aktif: true, ...(ids ? { ekip: { $in: ids } } : {}) }).populate('ekip', 'ad').sort('-createdAt').lean();
    const duzenleyebilir = (await ekipSecenekleri(req, 'duzenle')).length > 0;
    res.render('operations/list', { baslik: res.locals.t.op_title, liste, duzenleyebilir });
  } catch (e) { req.flash('hata', e.message); res.redirect('/'); }
});

router.get('/new', async (req, res) => {
  const ekipler = await ekipSecenekleri(req, 'duzenle');
  if (!ekipler.length) { req.flash('hata', res.locals.t.op_team_none); return res.redirect('/operations'); }
  res.render('operations/form', { baslik: res.locals.t.op_new, op: null, ekipler, kimlik: await kimlikHaritasi(ekipler), yerelDeger, ham: req.flash('ham')[0] || null });
});

function govdedenAlanlar(b) {
  return {
    ad: tr(b.ad).trim().slice(0, 150), afetTuru: tr(b.afetTuru).trim().slice(0, 100), bolge: tr(b.bolge).trim().slice(0, 200),
    olayZamani: tarihGir(b.olayZamani), baslamaZamani: tarihGir(b.baslamaZamani), ekipAdi: tr(b.ekipAdi).trim().slice(0, 150),
    ekipKodu: tr(b.ekipKodu).trim().toUpperCase().slice(0, 4) || 'TUR', ekipNo: tr(b.ekipNo).trim().slice(0, 20),
    varisZamani: tarihGir(b.varisZamani), ayrilisZamani: tarihGir(b.ayrilisZamani),
    gorevSektorleri: tr(b.gorevSektorleri).trim().slice(0, 500), not: tr(b.not).trim().slice(0, 2000),
  };
}

router.post('/', async (req, res) => {
  const t = res.locals.t;
  try {
    const a = govdedenAlanlar(req.body);
    if (!a.ad) { req.flash('hata', t.op_name_required); return res.redirect('/operations/new'); }
    if (!gecerliId(req.body.ekip)) return res.redirect('/operations/new');
    const org = await Organization.findOne({ _id: req.body.ekip, kademe: 'alt_birim', aktif: true }).select('ad').lean();
    const d = org && Y.ekipDuzeyi(req, org._id);
    if (!org || !(d && Y.yeter(d, 'duzenle'))) { req.flash('hata', t.yetki_err); return res.redirect('/operations'); }
    const kim_ = (await kimlikHaritasi([org]))[String(org._id)];
    const op = await Operasyon.create({ ...a, baslamaZamani: a.baslamaZamani || new Date(), ekip: org._id, ekipAdi: a.ekipAdi || org.ad, ekipNo: a.ekipNo || kim_.ekipNo, olusturan: kim(req) });
    for (const u of await aramaYeni(op)) op.cagri.push({ personel: u.personel._id, grup: u.aramaGrup || '', gorev: (u.gorevler || []).map(g => g.ad).join(', '), baslatan: !!u.aramaBaslatan, sira: u.aramaSira == null ? null : u.aramaSira });
    if (op.cagri.length) { await cagriSirala(op); await op.save(); }
    req.flash('basari', t.op_created(op.ad));
    git(res, op._id);
  } catch (e) { req.flash('hata', e.message); res.redirect('/operations/new'); }
});

router.get('/:id', opGerek('oku'), (req, res) => res.redirect(`/operations/${req.op._id}/s/genel`));

const OGELER = ['genel', 'cagri', 'katilim', 'kadro', 'ceride', 'manifesto'];

/** Sağ taraftaki süreç paneli için ortak veri */
async function surecVer(op) {
  const formlar = await OperasyonForm.find({ operasyon: op._id, aktif: true }).sort('kod createdAt').lean();
  return { formlar, surec: O.surec(op.toObject(), formlar) };
}

/** Süreçteki bir belgeye tıklayınca: boş çıktı, yeni form başlat ve bu belgenin kayıtları */
router.get('/:id/b/:kod', opGerek('oku'), async (req, res) => {
  try {
    const op = req.op, tanim = F.bul(req.params.kod);
    if (!tanim) return res.redirect(`/operations/${op._id}/s/genel`);
    const sv = await surecVer(op);
    const logoVar = !!(await birimLogosu(op.ekip));
    res.render('operations/show', {
      baslik: op.ad, op: op.toObject(), oge: 'b:' + tanim.kod, tanim, ekip: null, formlar: sv.formlar, surec: sv.surec, adaylar: [], yetkMap: new Map(), kisiAd: new Map(), ustAd: new Map(), donusAktif: new Set(), kisiTel: new Map(), cerideMap: new Map(), cerideOzel: [], yerelDeger,
      CERIDE: O.CERIDE, ROLLER: O.ROLLER, DURUMLAR: O.DURUMLAR, SONUCLAR: O.SONUCLAR, katalog: F.LISTE, duzenle: Y.yeter(req.duzey, 'duzenle'), logoVar,
    });
  } catch (e) { req.flash('hata', e.message); res.redirect('/operations'); }
});

router.get('/:id/s/:oge', opGerek('oku'), async (req, res) => {
  try {
    const op = req.op, oge = req.params.oge;
    if (!OGELER.includes(oge)) return res.redirect(`/operations/${op._id}/s/genel`);
    const [ekip, sv, uyeler, kisiler] = await Promise.all([
      Organization.findById(op.ekip).select('ad').lean(),
      surecVer(op),
      oge === 'kadro' ? EkipUyelik.find({ org: op.ekip, aktif: true }).populate('personel', 'ad soyad').lean() : [],
      Personel.find({ _id: { $in: [...op.kadro.map(k => k.personel), ...op.cagri.map(c => c.personel)] } }).select('ad soyad telefon').lean(),
    ]);
    const kisiAd = new Map(kisiler.map(k => [String(k._id), `${k.ad} ${k.soyad}`]));
    const kisiTel = new Map(kisiler.map(k => [String(k._id), k.telefon || '']));
    const yetkMap = new Map(uyeler.filter(u => u.personel).map(u => [String(u.personel._id), (u.yetkinlikler || []).filter(r => O.ROLLER.includes(r))]));
    const adaylar = uyeler.filter(u => u.personel).map(u => ({ id: String(u.personel._id), ad: `${u.personel.ad} ${u.personel.soyad}` })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    const cerideMap = new Map(op.ceride.filter(c => c.kod).map(c => [c.kod, c])); const cerideOzel = op.ceride.filter(c => !c.kod);
    const logoVar = !!(await birimLogosu(op.ekip));
    res.render('operations/show', {
      baslik: op.ad, op: op.toObject(), oge, ekip, formlar: sv.formlar, surec: sv.surec, O, adaylar, yetkMap, kisiAd, ustAd: await ustAdHaritasi(op, kisiAd), donusAktif: await donusAktifler(op), kisiTel, cerideMap, cerideOzel, yerelDeger,
      CERIDE: O.CERIDE, ROLLER: O.ROLLER, DURUMLAR: O.DURUMLAR, SONUCLAR: O.SONUCLAR, katalog: F.LISTE, duzenle: Y.yeter(req.duzey, 'duzenle'), logoVar,
    });
  } catch (e) { req.flash('hata', e.message); res.redirect('/operations'); }
});

// ── Arama listesi ve toplanma katılım (imza) listesi ──────────────────────
/** Ekibin arama listesinden (sıralı, listede olanlar) operasyonda henüz olmayanlar */
async function aramaYeni(op, hepsi) {
  const uyeler = await EkipUyelik.find({ org: op.ekip, aktif: true, aramaDahil: { $ne: false } }).populate('personel', 'ad soyad aktif').populate('gorevler', 'ad').lean();
  const var_ = new Set((op.cagri || []).map(c => String(c.personel)));
  return Ekip.aramaSirala(uyeler.filter(u => u.personel && u.personel.aktif !== false)).filter(u => hepsi || !var_.has(String(u.personel._id)));
}

/** Arama listesini grup ve ağırlığa göre (başlatan, grup liderleri, grup üyeleri) yeniden dizer; her satıra arayanı (ust) yazar */
async function cagriAgaci(op) {
  const kisiler = await Personel.find({ _id: { $in: op.cagri.map(c => c.personel) } }).select('ad soyad').lean();
  const ad = new Map(kisiler.map(k => [String(k._id), `${k.ad} ${k.soyad}`.trim()]));
  const dizi = Ekip.aramaAgacKur(op.cagri.map(c => ({ id: String(c._id), ad: ad.get(String(c.personel)) || '', grup: c.grup, sira: c.sira, baslatan: !!c.baslatan })));
  return { dizi, ad };
}
/** satır id → arayanın adı */
async function ustAdHaritasi(op, kisiAd) {
  const { dizi } = await cagriAgaci(op);
  const h = new Map(op.cagri.map(c => [String(c._id), c]));
  return new Map(dizi.filter(x => x.ust).map(x => [x.id, kisiAd.get(String(h.get(x.ust).personel)) || '']));
}
/** Lidere dönüş saati yalnız her grubun arama sırasına göre SON ulaşılanında (geliyor / gelemeyecek) etkindir; liderin altında üye yoksa lider, grubu olmayanlarda kişinin kendisi sayılır. Dönen: etkin satır id kümesi */
async function donusAktifler(op) {
  const { dizi } = await cagriAgaci(op);
  const cocuk = new Map(); dizi.forEach(x => { const k = x.ust || ''; if (!cocuk.has(k)) cocuk.set(k, []); cocuk.get(k).push(x); });
  const baslatan = dizi.find(x => x.baslatan);
  const kokId = baslatan ? baslatan.id : '';
  const sonuc = id => { const c = op.cagri.id(id); return c && ['geliyor', 'gelemez'].includes(c.sonuc); };
  const aktif = new Set();
  for (const c of cocuk.get(kokId) || []) {
    if (!baslatan && c.ust) continue;
    const uyeler = cocuk.get(c.id) || [];
    const grup = uyeler.length ? uyeler : [c];
    const son = [...grup].reverse().find(x => sonuc(x.id));
    if (son) aktif.add(son.id);
  }
  return aktif;
}
async function cagriSirala(op) {
  const { dizi } = await cagriAgaci(op);
  const h = new Map(op.cagri.map(c => [String(c._id), c]));
  op.cagri = dizi.map(x => h.get(x.id));
}

router.post('/:id/cagri/yukle', opGerek('duzenle'), async (req, res) => {
  try {
    // ekibin arama listesindeki grup, ağırlık ve başlatan bilgisi mevcut satırlara da yansır; olmayan kişiler eklenir
    const liste = await aramaYeni(req.op, true);
    const var_ = new Map(req.op.cagri.map(c => [String(c.personel), c]));
    let eklenen = 0, guncel = 0;
    const baslatanVar = liste.some(u => u.aramaBaslatan);
    for (const u of liste) {
      const ort = { grup: u.aramaGrup || '', gorev: (u.gorevler || []).map(g => g.ad).join(', '), baslatan: !!u.aramaBaslatan, sira: u.aramaSira == null ? null : u.aramaSira };
      const c = var_.get(String(u.personel._id));
      if (c) { Object.assign(c, ort); guncel++; } else { req.op.cagri.push({ personel: u.personel._id, ...ort }); eklenen++; }
    }
    if (baslatanVar) req.op.cagri.forEach(c => { if (!liste.some(u => String(u.personel._id) === String(c.personel) && u.aramaBaslatan)) c.baslatan = false; });
    await cagriSirala(req.op);
    await req.op.save();
    req.flash('basari', res.locals.t.op_call_loaded(eklenen, guncel)); git(res, req.op._id, req.body.donus === 'katilim' ? 'katilim' : 'cagri');
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, 'cagri'); }
});

router.post('/:id/cagri/zaman', opGerek('duzenle'), async (req, res) => {
  try {
    req.op.aramaIlk = tarihGir(req.body.aramaIlk); req.op.aramaSon = tarihGir(req.body.aramaSon);
    await req.op.save(); req.flash('basari', res.locals.t.op_call_saved);
  } catch (e) { req.flash('hata', e.message); }
  git(res, req.op._id, 'cagri');
});

/** İmza (katılım) listesinde geliş saati girilenleri göreve kadrosuna ekler (roller ekip üyeliğinden, telsiz kodu personel kartından); kadroda olanlara dokunmaz */
async function gelenleriKadroya(op) {
  const var_ = new Set(op.kadro.map(k => String(k.personel)));
  const gelen = op.cagri.filter(c => c.geldiZamani && !var_.has(String(c.personel)));
  if (!gelen.length) return 0;
  const uyeler = await EkipUyelik.find({ org: op.ekip, aktif: true, personel: { $in: gelen.map(c => c.personel) } }).select('personel yetkinlikler').lean();
  const kisiler = await Personel.find({ _id: { $in: gelen.map(c => c.personel) } }).select('telsizCagriKodu').lean();
  const uh = new Map(uyeler.map(u => [String(u.personel), u])), ph = new Map(kisiler.map(p => [String(p._id), p]));
  let n = 0;
  for (const c of gelen) {
    const u = uh.get(String(c.personel)); if (!u) continue;   // ekip üyesi olmayan kadroya otomatik girmez
    op.kadro.push({ personel: c.personel, roller: (u.yetkinlikler || []).filter(r => O.ROLLER.includes(r)), telsizKodu: ((ph.get(String(c.personel)) || {}).telsizCagriKodu || '').slice(0, 30) });
    n++;
  }
  return n;
}

router.post('/:id/cagri/kaydet', opGerek('duzenle'), async (req, res) => {
  const alan = req.body.alan === 'katilim' ? 'katilim' : 'cagri';
  try {
    for (const c of req.op.cagri) {
      const id = String(c._id), b = req.body;
      if (alan === 'cagri') {
        if (`ara_${id}` in b) c.aramaZamani = tarihGir(b[`ara_${id}`]);
        c.sonuc = O.SONUCLAR.includes(b[`sonuc_${id}`]) ? b[`sonuc_${id}`] : '';
        c.not = tr(b[`not_${id}`]).trim().slice(0, 200);
        if (`donus_${id}` in b) c.donus = tarihGir(b[`donus_${id}`]);
        c.grup = tr(b[`grup_${id}`]).trim().slice(0, 40);
        c.sira = b[`sira_${id}`] === '' || b[`sira_${id}`] == null ? null : Math.max(0, Math.min(9999, parseInt(b[`sira_${id}`], 10) || 0));
        c.baslatan = String(b.baslatan) === id;
      } else c.geldiZamani = tarihGir(b[`gel_${id}`]);
    }
    if (alan === 'cagri') await cagriSirala(req.op);
    let kadroya = 0;
    if (alan !== 'cagri') kadroya = await gelenleriKadroya(req.op);
    await req.op.save();
    req.flash('basari', res.locals.t.op_call_saved + (kadroya ? ' ' + res.locals.t.op_att_to_crew(kadroya) : '')); git(res, req.op._id, alan);
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, alan); }
});

router.post('/:id/cagri/:rid/remove', opGerek('duzenle'), async (req, res) => {
  const c = gecerliId(req.params.rid) ? req.op.cagri.id(req.params.rid) : null;
  if (c) { c.deleteOne(); await req.op.save(); }
  git(res, req.op._id, req.body.donus === 'katilim' ? 'katilim' : 'cagri');
});

router.get('/:id/cagri/pdf', opGerek('oku'), async (req, res) => {
  const t = res.locals.t;
  try {
    const kisiler = await Personel.find({ _id: { $in: req.op.cagri.flatMap(c => [c.personel]) } }).select('ad soyad telefon').lean();
    const m = new Map(kisiler.map(k => [String(k._id), k]));
    const ustH0 = new Map((await cagriAgaci(req.op)).dizi.map(x => [x.id, x.ust]));
    const satirlar = req.op.cagri.map(c => { const k = m.get(String(c.personel)) || {}; return { ad: `${k.ad || ''} ${k.soyad || ''}`.trim(), telefon: k.telefon || '', aramaZamani: c.aramaZamani, sonuc: c.sonuc, grup: c.grup || '', gorev: c.gorev || '', arayan: (() => { const u = ustH0.get(String(c._id)); const uc = u && req.op.cagri.id(u); const uk = uc && m.get(String(uc.personel)); return uk ? `${uk.ad} ${uk.soyad}` : ''; })(), baslatan: !!c.baslatan, not: c.not, geldiZamani: c.geldiZamani }; })
    ;
    const logo = req.query.logo !== '0' ? await birimLogosu(req.op.ekip) : null;
    const bos = req.query.bos === '1', ekipAdi = req.op.ekipAdi || '', antet = await antetVer(req.op);
    const katilim = req.query.tur === 'katilim';
    if (!katilim && req.query.duz !== 'tablo') {
      const bos0 = req.query.bos === '1';
      const kimlik = new Map(req.op.cagri.map(c => [String(c.personel), String(c._id)]));
      const { dizi } = await cagriAgaci(req.op); const aktifler = await donusAktifler(req.op); const ustH = new Map(dizi.map(x => [x.id, x.ust]));
      const dugumler = dizi.map(x => req.op.cagri.id(x.id)).map(c => { const k = m.get(String(c.personel)) || {}; return { id: String(c._id), ust: ustH.get(String(c._id)) || '', ad: `${k.ad || ''} ${k.soyad || ''}`.trim(), grup: c.grup || '', gorev: c.gorev || '', baslatan: !!c.baslatan, sonuc: c.sonuc, not: c.not, donus: aktifler.has(String(c._id)) ? c.donus : null }; });
      const buf0 = await Liste.aramaAgaci({ t, ekipAdi: req.op.ekipAdi || '', opAd: req.op.ad, dugumler, ilk: req.op.aramaIlk, son: req.op.aramaSon, bos: bos0, logo, antet: await antetVer(req.op) });
      res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="arama-agaci.pdf"', 'Cache-Control': 'no-store' });
      return res.send(buf0);
    }
    const ilkGelis = req.op.cagri.map(c => c.geldiZamani).filter(Boolean).sort((a, b) => a - b)[0];
    const buf = katilim
      ? await Liste.katilimListesi({ t, ekipAdi, tarih: req.op.baslamaZamani || req.op.createdAt || ilkGelis, satirlar, bos, logo, antet })
      : await Liste.aramaListesi({ t, ekipAdi, opAd: req.op.ad, ilk: req.op.aramaIlk, son: req.op.aramaSon, satirlar, bos, logo, antet });
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${katilim ? 'katilim' : 'arama'}-listesi.pdf"`, 'Cache-Control': 'no-store' });
    res.send(buf);
  } catch (e) { req.flash('hata', `${t.op_pdf_err} ${e.message}`); git(res, req.op._id, katilimDon(req)); }
});
const katilimDon = req => (req.query.tur === 'katilim' ? 'katilim' : 'cagri');

router.get('/:id/edit', opGerek('duzenle'), async (req, res) => {
  const ekipler = await Organization.find({ _id: req.op.ekip }).select('ad slug').lean();
  res.render('operations/form', { baslik: res.locals.t.op_edit, op: req.op.toObject(), ekipler, kimlik: await kimlikHaritasi(ekipler), yerelDeger, ham: null });
});

router.post('/:id', opGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    const a = govdedenAlanlar(req.body);
    if (!a.ad) { req.flash('hata', t.op_name_required); return res.redirect(`/operations/${req.op._id}/edit`); }
    Object.assign(req.op, a);
    if (O.DURUMLAR.includes(req.body.durum)) req.op.durum = req.body.durum;
    await req.op.save();
    req.flash('basari', t.op_updated); git(res, req.op._id);
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id); }
});

router.post('/:id/archive', opGerek('yonet'), async (req, res) => {
  req.op.aktif = false; await req.op.save();
  req.flash('basari', res.locals.t.op_archived); res.redirect('/operations');
});

/** Görev ceridesi: ceride_<kod>_b / ceride_<kod>_s alanları (datetime-local) */
router.post('/:id/ceride', opGerek('duzenle'), async (req, res) => {
  try {
    const sabit = O.CERIDE.map(kod => ({ kod, ad: '', baslangic: tarihGir(req.body[`b_${kod}`]), bitis: tarihGir(req.body[`s_${kod}`]) }));
    const dz = k => [].concat(req.body[k] || []);
    const ozel = dz('oz_ad').map((ad, i) => ({ kod: '', ad: tr(ad).trim().slice(0, 200), baslangic: tarihGir(dz('oz_b')[i]), bitis: tarihGir(dz('oz_s')[i]) }))
      .filter(c => c.ad);
    req.op.ceride = [...sabit.filter(c => c.baslangic || c.bitis), ...ozel];
    await req.op.save();
    req.flash('basari', res.locals.t.op_ceride_saved); git(res, req.op._id, 'ceride');
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, 'ceride'); }
});

/** Personel ve telsiz manifestosu: kadrodan; telsiz kodu kadroda yoksa personelin kayıtlı kodu yazılır */
router.get('/:id/manifesto/pdf', opGerek('oku'), async (req, res) => {
  const t = res.locals.t;
  try {
    const kisiler = await Personel.find({ _id: { $in: req.op.kadro.map(k => k.personel) } }).select('ad soyad telefon kanGrubu telsizCagriKodu').lean();
    const m = new Map(kisiler.map(k => [String(k._id), k]));
    const satirlar = req.op.kadro.map(k => { const p = m.get(String(k.personel)) || {}; return { ad: `${p.ad || ''} ${p.soyad || ''}`.trim(), rol: O.kadroRolleri(k).map(r => t.op_roles[r]).filter(Boolean).join(', '), kan: p.kanGrubu || '', telefon: p.telefon || '', telsiz: k.telsizKodu || p.telsizCagriKodu || '' }; });
    const logo = req.query.logo !== '0' ? await birimLogosu(req.op.ekip) : null;
    const buf = await Liste.manifestoPdf({ t, tur: req.query.tur === 'telsiz' ? 'telsiz' : 'personel', ekipAdi: req.op.ekipAdi || '', opAd: req.op.ad, satirlar, logo, antet: await antetVer(req.op) });
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="manifesto.pdf"', 'Cache-Control': 'no-store' });
    res.send(buf);
  } catch (e) { req.flash('hata', `${t.op_pdf_err} ${e.message}`); git(res, req.op._id, 'manifesto'); }
});

/** Görev ceridesi çıktısı: sabit adımlar + elle eklenen kayıtlar (?bos=1 → saatler boş) */
router.get('/:id/ceride/pdf', opGerek('oku'), async (req, res) => {
  const t = res.locals.t;
  try {
    const bos = req.query.bos === '1', logo = req.query.logo !== '0' ? await birimLogosu(req.op.ekip) : null;
    const m = new Map(req.op.ceride.filter(c => c.kod).map(c => [c.kod, c]));
    const f = d => (d ? `${Y.gunAyYilMetin(d)} ${String(new Date(d).getHours()).padStart(2, '0')}:${String(new Date(d).getMinutes()).padStart(2, '0')}` : '');
    const sat = [...O.CERIDE.map(k => ({ ad: t.op_ceride[k], c: m.get(k) })), ...req.op.ceride.filter(c => !c.kod).map(c => ({ ad: c.ad, c }))];
    const buf = await Liste.ceridePdf({ t, ekipAdi: req.op.ekipAdi || '', opAd: req.op.ad, logo, antet: await antetVer(req.op), satirlar: sat.map((s, i) => [String(i + 1), s.ad, bos || !s.c ? '' : f(s.c.baslangic), bos || !s.c ? '' : f(s.c.bitis)]) });
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="gorev-ceridesi.pdf"', 'Cache-Control': 'no-store' });
    res.send(buf);
  } catch (e) { req.flash('hata', `${t.op_pdf_err} ${e.message}`); git(res, req.op._id, 'ceride'); }
});

router.post('/:id/kadro', opGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    if (!gecerliId(req.body.personel)) return git(res, req.op._id, 'kadro');
    const uye = await EkipUyelik.findOne({ org: req.op.ekip, personel: req.body.personel, aktif: true }).lean();
    if (!uye) { req.flash('hata', t.yetki_err); return git(res, req.op._id, 'kadro'); }
    if (req.op.kadro.some(k => String(k.personel) === String(req.body.personel))) { req.flash('hata', t.op_crew_dup); return git(res, req.op._id, 'kadro'); }
    const kisi = await Personel.findById(req.body.personel).select('telsizCagriKodu').lean();
    const secili = [].concat(req.body.roller || []).filter(r => O.ROLLER.includes(r));
    req.op.kadro.push({ personel: req.body.personel, roller: secili.length ? secili : (uye.yetkinlikler || []).filter(r => O.ROLLER.includes(r)), telsizKodu: (tr(req.body.telsizKodu).trim() || (kisi && kisi.telsizCagriKodu) || '').slice(0, 30) });
    await req.op.save();
    req.flash('basari', t.op_crew_added); git(res, req.op._id, 'kadro');
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, 'kadro'); }
});

router.post('/:id/kadro/:kid/roller', opGerek('duzenle'), async (req, res) => {
  const k = gecerliId(req.params.kid) ? req.op.kadro.id(req.params.kid) : null;
  if (k) {
    const yeni = [].concat(req.body.roller || [], req.body.diger || []).filter(r => O.ROLLER.includes(r));
    k.roller = [...new Set(yeni)]; k.rol = '';
    await req.op.save(); req.flash('basari', res.locals.t.op_crew_roles_saved);
  }
  git(res, req.op._id, 'kadro');
});

router.post('/:id/kadro/:kid/remove', opGerek('duzenle'), async (req, res) => {
  const k = gecerliId(req.params.kid) ? req.op.kadro.id(req.params.kid) : null;
  if (k) { k.deleteOne(); await req.op.save(); req.flash('basari', res.locals.t.op_crew_removed); }
  git(res, req.op._id, 'kadro');
});

// ── AFAD formları ────────────────────────────────────────────────────────
function formTanimi(kod) { return F.bul(kod); }

router.post('/:id/forms', opGerek('duzenle'), async (req, res) => {
  const t = res.locals.t;
  try {
    const tanim = formTanimi(req.body.kod);
    if (!tanim) return git(res, req.op._id);
    if (!tanim.cok) {
      const var_ = await OperasyonForm.findOne({ operasyon: req.op._id, kod: tanim.kod, aktif: true }).lean();
      if (var_) { req.flash('basari', t.op_form_single); return res.redirect(`/operations/${req.op._id}/forms/${var_._id}`); }
    }
    const baslik = tr(req.body.baslik).trim().slice(0, 80);
    const mevcut = await OperasyonForm.find({ operasyon: req.op._id, aktif: true }).select('kod degerler').lean();
    const degerler = O.degerleriAyikla(tanim, O.ortakDoldur(tanim, tanim.onDoldur ? tanim.onDoldur(await ekKaynak(req.op)) : {}, mevcut, F.LISTE));
    const f = await OperasyonForm.create({ operasyon: req.op._id, kod: tanim.kod, baslik, degerler, olusturan: kim(req) });
    req.flash('basari', t.op_form_created(baslik || t.opf[tanim.kod].ad));
    res.redirect(`/operations/${req.op._id}/forms/${f._id}`);
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, 'formlar'); }
});

async function formBul(req, res) {
  if (!gecerliId(req.params.fid)) { git(res, req.op._id, 'formlar'); return null; }
  const f = await OperasyonForm.findOne({ _id: req.params.fid, operasyon: req.op._id, aktif: true });
  const tanim = f && formTanimi(f.kod);
  if (!f || !tanim) { git(res, req.op._id, 'formlar'); return null; }
  return { f, tanim };
}

router.get('/:id/forms/:fid', opGerek('oku'), async (req, res) => {
  try {
    const x = await formBul(req, res); if (!x) return;
    const sv = await surecVer(req.op);
    res.render('operations/form-edit', { baslik: res.locals.t.opf[x.tanim.kod].ad, op: req.op.toObject(), surec: sv.surec, oge: 'f:' + x.f._id, f: x.f.toObject(), tanim: x.tanim, duzenle: Y.yeter(req.duzey, 'duzenle'), logoVar: !!(await birimLogosu(req.op.ekip)) });
  } catch (e) { req.flash('hata', e.message); res.redirect('/operations'); }
});

router.post('/:id/forms/:fid', opGerek('duzenle'), async (req, res) => {
  try {
    const x = await formBul(req, res); if (!x) return;
    x.f.degerler = O.degerleriAyikla(x.tanim, req.body);
    x.f.markModified('degerler');
    x.f.baslik = tr(req.body._baslik).trim().slice(0, 80);
    await x.f.save();
    const digerleri = await OperasyonForm.find({ operasyon: req.op._id, aktif: true, _id: { $ne: x.f._id } });
    for (const d of O.ortakYay(x.tanim.kod, x.f.degerler, digerleri, F.LISTE)) { d.form.degerler = O.degerleriAyikla(F.bul(d.form.kod), d.degerler); d.form.markModified('degerler'); await d.form.save(); }
    req.flash('basari', res.locals.t.op_form_saved);
    res.redirect(`/operations/${req.op._id}/forms/${x.f._id}`);
  } catch (e) { req.flash('hata', e.message); git(res, req.op._id, 'formlar'); }
});

router.post('/:id/forms/:fid/remove', opGerek('duzenle'), async (req, res) => {
  const x = await formBul(req, res); if (!x) return;
  x.f.aktif = false; await x.f.save();
  req.flash('basari', res.locals.t.op_form_removed); git(res, req.op._id, 'b/' + x.tanim.kod);
});

async function pdfGonder(req, res, tanim, degerler, ad) {
  const logo = req.query.logo !== '0' ? await birimLogosu(req.op.ekip) : null;
  tanim = await Talimat.uygula(tanim, req.op.ekip);
  const buf = await PDF.olustur({ tanim, degerler, logo, antet: await antetVer(req.op) });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${ad}.pdf"`, 'Cache-Control': 'no-store' });
  res.send(Buffer.from(buf));
}

router.get('/:id/forms/:fid/pdf', opGerek('oku'), async (req, res) => {
  try {
    const x = await formBul(req, res); if (!x) return;
    await pdfGonder(req, res, x.tanim, x.f.degerler || {}, `${x.tanim.kod}-${x.f._id}`);
  } catch (e) { req.flash('hata', `${res.locals.t.op_pdf_err} ${e.message}`); git(res, req.op._id, 'formlar'); }
});

router.get('/:id/blank/:kod/pdf', opGerek('oku'), async (req, res) => {
  try {
    const tanim = formTanimi(req.params.kod);
    if (!tanim) return git(res, req.op._id, 'formlar');
    await pdfGonder(req, res, tanim, {}, `${tanim.kod}-bos`);
  } catch (e) { req.flash('hata', `${res.locals.t.op_pdf_err} ${e.message}`); git(res, req.op._id, 'formlar'); }
});

module.exports = router;
