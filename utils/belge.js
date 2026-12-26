'use strict';
/**
 * Personel belgeleri: yükleme denetimi (yalnız PDF/JPEG/PNG, içerik imzasıyla), özel dizine kayıt, süre/eksik hesabı.
 * Dosyalar uploads/_ozel/personel/<kişiId>/ altına rastgele adla yazılır. Bu dizin app.js'de statik sunumdan çıkarılmıştır;
 * erişim yalnız kimlik doğrulamalı rotadan yapılır.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ROOT } = require('./photos');

const OZEL = path.join(ROOT, '_ozel');
const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' };

/** İçerik imzasından tür: pdf | jpg | png | null (dosya adındaki uzantıya güvenilmez) */
function tipBul(buf) {
  if (!buf || buf.length < 8) return null;
  if (buf.slice(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'jpg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'png';
  return null;
}

// Tarayıcı dosya adını latin1 gönderir; UTF-8'e çevir, yol bileşenlerini at
function temizAd(orijinal) {
  let ad = Buffer.from(String(orijinal || ''), 'latin1').toString('utf8');
  if (ad.includes('\uFFFD')) ad = String(orijinal);
  ad = path.basename(ad.replace(/\\/g, '/')).replace(/[\u0000-\u001f"<>|?*:]/g, '').trim();
  return ad.slice(0, 150) || 'belge';
}

/** alt: _ozel altındaki klasör (personel | akreditasyon) */
async function kaydet(kayitId, file, alt = 'personel') {
  const tip = tipBul(file.buffer);
  if (!tip) throw new Error('tür');
  const dir = path.join(OZEL, alt, String(kayitId));
  await fs.promises.mkdir(dir, { recursive: true });
  const name = crypto.randomBytes(16).toString('hex') + '.' + tip;
  await fs.promises.writeFile(path.join(dir, name), file.buffer);
  return { ad: temizAd(file.originalname), yol: `_ozel/${alt}/${kayitId}/${name}`, boyut: file.size || file.buffer.length, tip };
}

function yolBul(yol) {
  const p = path.join(ROOT, yol);
  if (!p.startsWith(OZEL + path.sep)) throw new Error('yol');
  return p;
}

const GUN = 86400000;
const gunBasi = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

/** Tek kaydın süre durumu: surekli | yaklasiyor | gecmis | suresiz  (+ kalan gün) */
function sureDurumu(b, uyariGun, bugun = new Date()) {
  if (!b.gecerlilik) return { durum: 'suresiz', gun: null };
  const g = Math.round((Date.UTC(new Date(b.gecerlilik).getUTCFullYear(), new Date(b.gecerlilik).getUTCMonth(), new Date(b.gecerlilik).getUTCDate()) - gunBasi(bugun)) / GUN);
  if (g < 0) return { durum: 'gecmis', gun: g };
  if (g <= uyariGun) return { durum: 'yaklasiyor', gun: g };
  return { durum: 'gecerli', gun: g };
}
const dosyaVar = b => (b.dosyalar || []).some(f => f.aktif !== false);

/**
 * Bir kişinin belge özeti. turler: kişiye uygulanan (iç/dış) aktif belge türleri; belgeler: kişinin aktif kayıtları.
 * Dönüş: { satirlar:[{tur, kayitlar:[{b, sure, dosyaVar}], durum}], eksik, gecmis, yaklasan, bekleyen }
 * durum (tür düzeyinde): eksik | bekliyor | gecmis | yaklasiyor | tamam | yok (zorunlu değil, kayıt yok)
 */
function ozet(turler, belgeler, uyariGun, bugun = new Date()) {
  const satirlar = turler.map(tur => {
    const kayitlar = belgeler.filter(b => String(b.tur && b.tur._id ? b.tur._id : b.tur) === String(tur._id) && b.aktif !== false)
      .map(b => ({ b, sure: sureDurumu(b, uyariGun, bugun), dosyaVar: dosyaVar(b) }));
    let durum;
    if (!kayitlar.length) durum = tur.zorunlu ? 'eksik' : 'yok';
    else {
      const gecerli = kayitlar.filter(k => k.sure.durum !== 'gecmis');
      if (!gecerli.length) durum = 'gecmis';
      else if (!gecerli.some(k => k.dosyaVar)) durum = 'bekliyor';
      else if (gecerli.some(k => k.sure.durum === 'yaklasiyor') && !gecerli.some(k => k.sure.durum === 'gecerli' || k.sure.durum === 'suresiz')) durum = 'yaklasiyor';
      else durum = 'tamam';
    }
    return { tur, kayitlar, durum };
  });
  const say = d => satirlar.filter(s => s.durum === d && (d !== 'yok')).length;
  return { satirlar, eksik: say('eksik'), gecmis: say('gecmis'), yaklasan: say('yaklasiyor'), bekleyen: say('bekliyor') };
}

/** GG.AA.YYYY veya YYYY-AA-GG → Date | null | undefined (geçersiz) */
function tarihOku(v) {
  const s = String(v || '').trim(); if (!s) return null;
  const m = s.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})$/);
  const d = m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : new Date(s);
  return isNaN(d) ? undefined : d;
}

module.exports = { OZEL, MIME, tipBul, temizAd, kaydet, yolBul, sureDurumu, dosyaVar, ozet, tarihOku };
