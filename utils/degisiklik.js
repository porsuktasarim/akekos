'use strict';
/** Değişiklik açıklaması (gerekçe) zorunluluğu ve değişiklik günlüğü yazımı. */
const DegisiklikKaydi = require('../models/DegisiklikKaydi');
const { tarihOku } = require('./belge');

const EN_AZ = 5;

/** Gerekçe metni: en az EN_AZ karakter. Yoksa Error. */
function aciklamaOku(v, t) {
  const s = String(v || '').trim().slice(0, 1000);
  if (s.length < EN_AZ) throw new Error(t.deg_err_required(EN_AZ));
  return s;
}

/** Elle girilen zorunlu tarih (GG.AA.YYYY veya YYYY-AA-GG). Boş ya da geçersizse Error. */
function tarihZorunlu(v, ad, t) {
  const d = tarihOku(v);
  if (d === undefined) throw new Error(t.pdoc_err_date(v));
  if (!d) throw new Error(t.deg_err_date_required(ad));
  return d;
}

/** Günlüğe yazar; günlük yazılamazsa asıl işlemi bozmaz. */
async function yaz(req, { tur, hedef, org = null, personel = null, islem, ozet = '', aciklama = '' }) {
  try {
    await DegisiklikKaydi.create({ tur, hedef, org, personel, islem, ozet, aciklama, kullanici: req && req.session && req.session.user ? req.session.user.ad : '' });
  } catch (e) { /* günlük best-effort */ }
}

module.exports = { EN_AZ, aciklamaOku, tarihZorunlu, yaz };
