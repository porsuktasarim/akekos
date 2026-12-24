'use strict';
/**
 * Hassas kimlik verileri (TC kimlik no, pasaport no) için şifreleme yardımcısı.
 *  - sifrele/coz : AES-256-GCM, geri açılabilir (yalnız yetkili ekranlarda gösterilir)
 *  - izle        : HMAC-SHA256, şifreyi açmadan mükerrer kayıt kontrolü ve arama için
 * Anahtar VERI_ANAHTARI ortam değişkeninden gelir (depoya girmez, Coolify'da tanımlanır).
 * Anahtar kaybolursa şifreli alanlar geri alınamaz; ayrıca yedeklenmelidir.
 */
const crypto = require('crypto');

function anahtar(amac) {
  const ham = process.env.VERI_ANAHTARI;
  if (!ham || ham.length < 16) { const e = new Error('VERI_ANAHTARI_YOK'); e.kod = 'ANAHTAR_YOK'; throw e; }
  return crypto.createHash('sha256').update(amac + ':' + ham).digest();
}
const hazir = () => !!(process.env.VERI_ANAHTARI && process.env.VERI_ANAHTARI.length >= 16);

function sifrele(metin) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', anahtar('enc'), iv);
  const ct = Buffer.concat([c.update(String(metin), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map(b => b.toString('base64')).join('.');
}
function coz(paket) {
  if (!paket) return '';
  const [iv, tag, ct] = String(paket).split('.').map(s => Buffer.from(s, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', anahtar('enc'), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}
const izle = (metin) => crypto.createHmac('sha256', anahtar('mac')).update(String(metin).trim().toUpperCase()).digest('hex');

/** TC kimlik no doğrulama (11 hane, algoritma) */
function tcGecerli(tc) {
  if (!/^[1-9]\d{10}$/.test(tc)) return false;
  const d = tc.split('').map(Number);
  const o = (d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7]);
  if (((o % 10) + 10) % 10 !== d[9]) return false;
  return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}
/** 286*****94 biçimi */
const maske = (tc) => (tc && tc.length === 11) ? tc.slice(0, 3) + '*****' + tc.slice(-2) : (tc ? '*'.repeat(Math.max(0, tc.length - 2)) + tc.slice(-2) : '');

module.exports = { hazir, sifrele, coz, izle, tcGecerli, maske };
