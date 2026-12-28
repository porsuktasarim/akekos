'use strict';
/**
 * Personel kimlik kartı (55 × 85 mm, dikey; Bakanlık Kurumsal Kimlik Kılavuzu 4.5/4.6 düzenine göre):
 *  • fotoğraf: uploads/_ozel/personel/<id>/foto-<rastgele>.jpg (statik sunulmaz, yalnız kimlik doğrulamalı rotadan)
 *  • karekod kodu: rastgele, tahmin edilemez; kart kaybolunca yenilenir (eski karekod geçersiz olur)
 *  • karttaki yazılar lang/tr.js'dedir; bu dosya yalnız veri/yardımcı içerir.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const QRCode = require('qrcode');
const { ROOT } = require('./photos');

const FOTO_DIZIN = id => path.join(ROOT, '_ozel', 'personel', String(id));
const ASSET = path.join(__dirname, '..', 'assets', 'kimlik');
const EN_AZ_PIKSEL = 240;   // kısa kenar; 2,5 × 3 cm fotoğraf için altı çok düşük çözünürlük olur

/** 16 karakterlik, URL'de güvenli rastgele kod */
const kodUret = () => crypto.randomBytes(12).toString('base64url');
const kodGecerli = k => typeof k === 'string' && /^[A-Za-z0-9_-]{16}$/.test(k);

/** Yüklenen görseli doğrular (gerçekten görsel mi), EXIF yönünü uygular, 5:6 oranında kırpıp 600×720 JPEG yazar. Dosya adını (yol) döndürür. */
async function fotoKaydet(personelId, buffer) {
  const meta = await sharp(buffer, { failOn: 'error' }).metadata();   // geçersiz görselde hata verir
  if (Math.min(meta.width || 0, meta.height || 0) < EN_AZ_PIKSEL) { const e = new Error('kucuk'); e.kod = 'KUCUK'; throw e; }
  const dir = FOTO_DIZIN(personelId);
  await fs.promises.mkdir(dir, { recursive: true });
  const ad = `foto-${crypto.randomBytes(8).toString('hex')}.jpg`;
  await sharp(buffer, { failOn: 'error' }).rotate()
    .resize({ width: 600, height: 720, fit: 'cover', position: 'attention' })
    .jpeg({ quality: 88 }).toFile(path.join(dir, ad));
  return ad;
}
function fotoYolu(personelId, ad) {
  const dir = FOTO_DIZIN(personelId), p = path.join(dir, path.basename(String(ad)));
  if (!p.startsWith(dir + path.sep)) throw new Error('yol');
  return p;
}
async function fotoSil(personelId, ad) {
  if (!ad) return;
  try { await fs.promises.unlink(fotoYolu(personelId, ad)); } catch (e) { /* yoksa sorun değil */ }
}

/** Karekod (SVG metni) */
const qrSvg = url => QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });

/** Herkese açık sayfanın adresi: APP_URL varsa o, yoksa isteğin alan adı (ters vekil arkasında X-Forwarded-Proto'ya bakılır) */
function tabanUrl(req) {
  if (process.env.APP_URL) return String(process.env.APP_URL).replace(/\/+$/, '');
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  return `${proto}://${req.get('host')}`;
}

let _rozetler = null;
/** Kılavuzdaki beyaz Türk bayrağı ve Bakanlık rozetleri (data URI) */
function rozetler() {
  if (!_rozetler) {
    const oku = ad => 'data:image/png;base64,' + fs.readFileSync(path.join(ASSET, ad)).toString('base64');
    _rozetler = { bayrak: oku('rozet-bayrak.png'), bakanlik: oku('rozet-bakanlik.png') };
  }
  return _rozetler;
}

/** Karttaki değişken yazılar. birimAd: AKE tam adı, antetAdi: parantez içinde (boşsa yazılmaz). */
function kartYazilari(p, birimAd, antetAdi) {
  const buyuk = s => String(s || '').toLocaleUpperCase('tr-TR');
  const tam = String(birimAd || '').trim(), ant = String(antetAdi || '').trim();
  return { adSoyad: buyuk(`${p.ad} ${p.soyad}`.trim()), unvan: String(p.unvan || '').trim(), birim: ant && ant !== tam ? (tam ? `${tam} (${ant})` : ant) : tam };
}

module.exports = { kodUret, kodGecerli, fotoKaydet, fotoYolu, fotoSil, qrSvg, tabanUrl, rozetler, kartYazilari, EN_AZ_PIKSEL };
