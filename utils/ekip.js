'use strict';
/**
 * Ekip (alt birim) akreditasyon ve üyelik kuralları — veritabanı denetimleri.
 * Kurallar: akredite ekibe akreditasyonsuz kişi girmez · kişi aynı hizmet alanında yalnız bir akredite ekipte olur ·
 * görev başına en fazla sayı · mentör akredite kişidir, o ekibin üyesi değildir, ekip akredite değilken atanır.
 */
const t = require('../lang/tr');
const Organization = require('../models/Organization');
const Personel = require('../models/Personel');
const Akreditasyon = require('../models/Akreditasyon');
const EkipUyelik = require('../models/EkipUyelik');
const EkipMentor = require('../models/EkipMentor');
const EkipGorevi = require('../models/EkipGorevi');
const HizmetAlani = require('../models/HizmetAlani');
const A = require('./akreditasyon');

const adSoyad = p => `${p.ad} ${p.soyad}`;

/** Bir birimin bağlı olduğu AKE'nin id'si (birim AKE ise kendisi); bulunamazsa null */
async function akeBul(orgId) {
  let id = orgId;
  for (let i = 0; i < 8 && id; i++) {
    const o = await Organization.findById(id).select('kademe ust').lean();
    if (!o) return null;
    if (o.kademe === 'ake') return o._id;
    id = o.ust;
  }
  return null;
}

/** AKE'ye ve altındaki alt birimlere bağlı birim id'leri */
async function akeBirimleri(akeId) {
  const alt = await Organization.find({ ust: akeId }).select('_id').lean();
  return [akeId, ...alt.map(x => x._id)];
}

/** Ekibin yerli (aktif/askıda) akreditasyonu — hizmet alanıyla birlikte */
const ekipAkr = orgId => Akreditasyon.findOne({ hedef: 'ekip', org: orgId, aktif: true, durum: { $in: ['aktif', 'askida'] } }).populate('hizmetAlani').lean();
const kisiAkrler = personelId => Akreditasyon.find({ hedef: 'kisi', personel: personelId, aktif: true }).populate('hizmetAlani', 'ad duzeyler duzeyDenetimi').lean();

/**
 * Kişi bu ekibe üye olabilir mi? Hata varsa Error fırlatır.
 * haricUyelik: düzenlenen üyelik (kendi kaydı sayılmaz)
 */
async function uyeKontrol(org, p, { akr } = {}) {
  if (p.aktif === false) throw new Error(t.ekip_err_person_passive(adSoyad(p)));
  const ake = await akeBul(org._id), kisiAke = p.orgId ? await akeBul(p.orgId) : null;
  if (p.orgId && ake && kisiAke && String(ake) !== String(kisiAke)) throw new Error(t.ekip_err_other_ake(adSoyad(p)));
  const ea = akr === undefined ? await ekipAkr(org._id) : akr;
  if (!ea) return;
  const r = A.uyeUygunMu(ea, await kisiAkrler(p._id));
  if (!r.ok) throw new Error(r.neden === 'yok' ? t.ekip_err_no_accr(adSoyad(p), ea.hizmetAlani.ad) : t.ekip_err_level(adSoyad(p), ea.hizmetAlani.ad, ea.duzey));
  await ayniAlanKontrol(org._id, p, ea.hizmetAlani);
}

/** Kişi aynı hizmet alanında başka bir akredite ekipte üye olamaz */
async function ayniAlanKontrol(orgId, p, alan) {
  const diger = await EkipUyelik.find({ personel: p._id, aktif: true, org: { $ne: orgId } }).select('org').lean();
  if (!diger.length) return;
  const akrler = await Akreditasyon.find({ hedef: 'ekip', org: { $in: diger.map(x => x.org) }, aktif: true, durum: { $in: ['aktif', 'askida'] }, hizmetAlani: alan._id }).populate('org', 'ad').lean();
  if (akrler.length) throw new Error(t.ekip_err_same_area(adSoyad(p), alan.ad, akrler[0].org ? akrler[0].org.ad : '?'));
}

/** Görev listesi: aktif görev id'leri; görev başına en fazla sayı aşılırsa Error. haricUyelikId: güncellenen üyelik */
async function gorevKontrol(orgId, gorevIdleri, haricUyelikId) {
  const ids = [...new Set((gorevIdleri || []).map(String))];
  if (!ids.length) return [];
  const gorevler = await EkipGorevi.find({ _id: { $in: ids }, aktif: true }).lean();
  if (gorevler.length !== ids.length) throw new Error(t.ekip_err_role_bad);
  for (const g of gorevler) {
    if (!g.enFazla) continue;
    const q = { org: orgId, aktif: true, gorevler: g._id };
    if (haricUyelikId) q._id = { $ne: haricUyelikId };
    const n = await EkipUyelik.countDocuments(q);
    if (n >= g.enFazla) throw new Error(t.ekip_err_role_max(g.ad, g.enFazla));
  }
  return gorevler.map(g => g._id);
}

/** Mentör kontrolü: ekip akredite olmamalı, kişi ekibin üyesi olmamalı, kişinin etkin akreditasyonu olmalı */
async function mentorKontrol(org, p) {
  if (await ekipAkr(org._id)) throw new Error(t.ekip_err_mentor_accredited);
  if (p.aktif === false) throw new Error(t.ekip_err_person_passive(adSoyad(p)));
  if (await EkipUyelik.exists({ org: org._id, personel: p._id, aktif: true })) throw new Error(t.ekip_err_mentor_member(adSoyad(p)));
  if (!(await kisiAkrler(p._id)).some(a => A.etkin(a))) throw new Error(t.ekip_err_mentor_noaccr(adSoyad(p)));
}

/** Ekip akreditasyonu girilirken: mevcut üyelerin hepsi uygun olmalı */
async function ekipAkrUyeKontrol(org, alan, duzey) {
  const uyeler = await EkipUyelik.find({ org: org._id, aktif: true }).populate('personel', 'ad soyad aktif orgId').lean();
  const sahte = { hizmetAlani: alan, duzey };
  const kotu = [];
  for (const u of uyeler) {
    if (!u.personel) continue;
    const r = A.uyeUygunMu(sahte, await kisiAkrler(u.personel._id));
    if (!r.ok) kotu.push(`${adSoyad(u.personel)} (${r.neden === 'yok' ? t.ekip_why_none : t.ekip_why_level})`);
    else { try { await ayniAlanKontrol(org._id, u.personel, alan); } catch (e) { kotu.push(`${adSoyad(u.personel)} (${t.ekip_why_other_team})`); } }
  }
  if (kotu.length) throw new Error(t.ekip_err_members_bad(kotu));
}

/** Tarih ve alan doğrulaması (ekip / kişi ortak) — { alan, duzey } döner */
async function akrAlanKontrol(alanId, duzey) {
  const alan = alanId ? await HizmetAlani.findById(alanId).lean() : null;
  if (!alan || alan.aktif === false) throw new Error(t.akr_err_area);
  const duzeyler = A.duzeyAdlari(alan);
  let d = String(duzey || '').trim();
  if (duzeyler.length) {
    const i = A.duzeyIndeks(alan, d);
    if (i < 0) throw new Error(t.akr_err_level(alan.ad, duzeyler.join(', ')));
    d = duzeyler[i];
  } else d = '';
  return { alan, duzey: d };
}

/**
 * Yeni akreditasyon kaydı — kapsamdaki önceki yerli kaydı kapatır. alanlar: { hedef, org|personel, hizmetAlani, duzey, belgeNo, baslangic, bitis, not, dosyalar }
 * Dönüş: { kayit, kapanan, mentorBitti }
 */
async function akrKaydet(alanlar) {
  const { alan, duzey } = await akrAlanKontrol(alanlar.hizmetAlani, alanlar.duzey);
  if (!alanlar.baslangic || !alanlar.bitis) throw new Error(t.akr_err_dates);
  if (alanlar.bitis <= alanlar.baslangic) throw new Error(t.akr_err_order);
  let kapsam, mentorBitti = 0;
  if (alanlar.hedef === 'ekip') {
    const org = await Organization.findById(alanlar.org).select('kademe aktif ad').lean();
    if (!org || org.kademe !== 'alt_birim' || org.aktif === false) throw new Error(t.akr_err_unit);
    await ekipAkrUyeKontrol(org, alan, duzey);
    kapsam = { hedef: 'ekip', org: org._id };
  } else {
    const p = await Personel.findById(alanlar.personel).select('aktif').lean();
    if (!p) throw new Error(t.pers_not_found);
    kapsam = { hedef: 'kisi', personel: p._id, hizmetAlani: alan._id };
  }
  const kayit = await Akreditasyon.create({ ...(alanlar._id ? { _id: alanlar._id } : {}), ...kapsam, hizmetAlani: alan._id, duzey, belgeNo: alanlar.belgeNo || '', baslangic: alanlar.baslangic, bitis: alanlar.bitis, durum: 'aktif', not: alanlar.not || '', dosyalar: alanlar.dosyalar || [] });
  const simdi = new Date();
  const kapanan = await Akreditasyon.updateMany({ ...kapsam, _id: { $ne: kayit._id }, aktif: true, durum: { $in: ['aktif', 'askida'] } }, { $set: { durum: 'kapali', durumTarihi: simdi } });
  if (alanlar.hedef === 'ekip') {
    const m = await EkipMentor.updateMany({ org: alanlar.org, aktif: true }, { $set: { aktif: false, bitis: simdi } });
    mentorBitti = m.modifiedCount || m.nModified || 0;
  }
  return { kayit, kapanan: kapanan.modifiedCount || kapanan.nModified || 0, mentorBitti };
}

/** Üyenin durumu: uygun mu? (ekip akreditasyonuna göre canlı hesap) → { ok, neden } */
function uyeDurumu(ea, akrler) { return A.uyeUygunMu(ea, akrler); }

/**
 * Alt birimler için özet (liste sayfası): akreditasyon, üye sayısı, asgari, uyarı.
 * Dönüş: Map(orgId → { akr, gorunen, uye, asgari, altinda, mentor, uygunsuz })
 */
async function ozetler(orgIdleri, uyariGun, bugun = new Date()) {
  const [akrler, uyeler, mentorlar] = await Promise.all([
    Akreditasyon.find({ hedef: 'ekip', org: { $in: orgIdleri }, aktif: true, durum: { $in: ['aktif', 'askida'] } }).populate('hizmetAlani').lean(),
    EkipUyelik.find({ org: { $in: orgIdleri }, aktif: true }).populate('personel', 'ad soyad aktif').lean(),
    EkipMentor.find({ org: { $in: orgIdleri }, aktif: true }).select('org').lean(),
  ]);
  const harita = new Map();
  for (const id of orgIdleri) harita.set(String(id), { akr: null, gorunen: null, uye: 0, asgari: null, altinda: false, mentor: 0, uygunsuz: 0 });
  for (const a of akrler) { const o = harita.get(String(a.org)); o.akr = a; o.gorunen = A.gorunen(a, uyariGun, bugun); o.asgari = A.asgariUye(a.hizmetAlani, a.duzey); }
  const kisiIdleri = [...new Set(uyeler.filter(u => u.personel).map(u => String(u.personel._id)))];
  const tumKisiAkr = kisiIdleri.length ? await Akreditasyon.find({ hedef: 'kisi', personel: { $in: kisiIdleri }, aktif: true }).lean() : [];
  const kisiMap = new Map();
  tumKisiAkr.forEach(a => { const k = String(a.personel); if (!kisiMap.has(k)) kisiMap.set(k, []); kisiMap.get(k).push(a); });
  for (const u of uyeler) {
    const o = harita.get(String(u.org)); if (!o || !u.personel) continue;
    o.uye++;
    if (o.akr && !A.uyeUygunMu(o.akr, kisiMap.get(String(u.personel._id)) || [], bugun).ok) o.uygunsuz++;
  }
  mentorlar.forEach(m => { const o = harita.get(String(m.org)); if (o) o.mentor++; });
  for (const o of harita.values()) o.altinda = !!(o.akr && o.asgari !== null && o.uye < o.asgari);
  return harita;
}

/** Ekip arama listesi sırası: sıra numarası verilenler önce (küçükten büyüğe), sonra ada göre. Üyelik kayıtları personel populate edilmiş gelir. */
/**
 * Arama ağacı kuralı (elle "kim kimi arar" seçimi yok):
 *  - Aramayı başlatan kökte; gruba girmeyen herkesi ve her grubun lideri (en düşük ağırlık, genelde 0) onu arar... yani onun tarafından aranır.
 *  - Grup lideri kendi grubundakileri ağırlık sırasıyla arar; aynı ağırlıkta olanlar ad sırasıyla gelir.
 * items: [{id, ad, grup, sira, baslatan}] → arama sırasına dizilmiş [{...item, ust (id|''), derinlik}]
 */
function aramaAgacKur(items) {
  const trk = (a, b) => (a || '').localeCompare(b || '', 'tr');
  const w = x => (x.sira == null || x.sira === '' || isNaN(x.sira) ? 9999 : Number(x.sira));
  const kars = (a, b) => (w(a) - w(b)) || trk(a.ad, b.ad);
  const baslatan = items.find(x => x.baslatan) || null;
  const out = [];
  const koy = (x, ust, derinlik) => { out.push({ ...x, ust: ust ? ust.id : '', derinlik }); return x; };
  const gruplar = new Map(), gruptasiz = [];
  for (const x of items) {
    if (baslatan && x.id === baslatan.id) continue;
    if (x.grup) { if (!gruplar.has(x.grup)) gruplar.set(x.grup, []); gruplar.get(x.grup).push(x); } else gruptasiz.push(x);
  }
  if (baslatan) koy(baslatan, null, 0);
  const d1 = baslatan ? 1 : 0;
  // başlatanın doğrudan aradıkları: grup liderleri (grup adı sırasıyla) ve grupsuzlar
  const ilkler = [];
  for (const g of [...gruplar.keys()].sort(trk)) { const u = gruplar.get(g).sort(kars); ilkler.push({ lider: u[0], uyeler: u.slice(1) }); }
  for (const x of gruptasiz.sort(kars)) ilkler.push({ lider: x, uyeler: [] });
  for (const k of ilkler) { koy(k.lider, baslatan, d1); k.uyeler.forEach(u => koy(u, k.lider, d1 + 1)); }
  return out;
}

function aramaSirala(uyeler) {
  const ad = u => `${u.personel.ad} ${u.personel.soyad}`;
  const dizi = aramaAgacKur(uyeler.map(u => ({ id: String(u._id), ad: ad(u), grup: u.aramaGrup || '', sira: u.aramaSira, baslatan: !!u.aramaBaslatan })));
  const harita = new Map(uyeler.map(u => [String(u._id), u]));
  return dizi.map(x => Object.assign({}, harita.get(x.id), { _derinlik: x.derinlik, _arayan: x.ust ? harita.get(x.ust) : null }));
}

module.exports = { aramaAgacKur, aramaSirala, akeBul, akeBirimleri, ekipAkr, kisiAkrler, uyeKontrol, ayniAlanKontrol, gorevKontrol, mentorKontrol, ekipAkrUyeKontrol, akrAlanKontrol, akrKaydet, uyeDurumu, ozetler, adSoyad };
