'use strict';
/**
 * Kurum logoları (Bakanlık, taşra, il/bölge, AKE, alt birim) ve çıktılarda kullanım kuralları.
 *
 * Dayanak: Tarım ve Orman Bakanlığı Yayın Yönetmeliği (RG 20.12.2025, 33113) —
 *   md. 17(1): Bakanlık birimlerinin yayınlarında Bakanlık adı ve logosu, Bakanlık kurumsal kimliğine uygun biçimde yer alır.
 *   md. 24: Bakanlık dışındaki kişi/kuruluşların Bakanlık logosunu kullanması yazılı izne tabidir;
 *           logo Bakanlık Kurumsal Kimlik Kılavuzu'ndaki esaslara göre kullanılır.
 * Kılavuzun ayrıntıları (yerleşim, boşluk, renk) BİLİNEN değerlerle değil, aşağıdaki KURALLAR tablosuyla yönetilir;
 * kılavuz elimize geçince yalnız bu dosya güncellenir.
 *
 * Genel ilkeler (her çıktıda): logo oranı bozulmaz, kırpılmaz, renk/efekt uygulanmaz, üstüne yazı bindirilmez,
 * çevresinde boşluk bırakılır; yalnız yüklenen özgün dosya kullanılır (boyutlandırma dışında değiştirilmez).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const Organization = require('../models/Organization');

const ROOT = path.join(__dirname, '..', 'uploads', 'logos');

/**
 * Çıktı türüne göre hangi logolar nerede yer alır.
 *  bakanlik: 'zorunlu' | 'yok'    — resmî çıktılarda Bakanlık logosu (md. 17/1)
 *  birim:    'varsa' | 'yok'      — bağlı AKE / birim logosu
 *  konum:    kâğıt üzerindeki yerleşim
 */
const KURALLAR = {
  kunye:  { bakanlik: 'zorunlu', birim: 'varsa', bakanlikKonum: 'ust-sol', birimKonum: 'ust-sag', azamiYukseklikMm: 18 },
  tutanak: { bakanlik: 'zorunlu', birim: 'varsa', bakanlikKonum: 'ust-sol', birimKonum: 'ust-sag', azamiYukseklikMm: 18 },
  rapor:  { bakanlik: 'zorunlu', birim: 'varsa', bakanlikKonum: 'ust-sol', birimKonum: 'ust-sag', azamiYukseklikMm: 18 },
  etiket: { bakanlik: 'yok', birim: 'yok' },            // küçük barkod/QR etiketi: logo yer almaz
  liste:  { bakanlik: 'yok', birim: 'yok' },            // ekran listeleri ve Excel dışa aktarımı
};

async function saveLogo(orgId, buffer) {
  await fs.promises.mkdir(ROOT, { recursive: true });
  const name = `${orgId}-${crypto.randomBytes(6).toString('hex')}.png`;
  // Yalnız sığdırarak küçültür (kırpma/renk değişikliği yok); saydamlık korunur
  await sharp(buffer, { failOn: 'error' })
    .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 9 }).toFile(path.join(ROOT, name));
  return name;
}
async function removeFile(name) {
  if (!name) return;
  try { await fs.promises.unlink(absPath(name)); } catch (e) { /* yoksa sorun değil */ }
}
function absPath(name) {
  const p = path.join(ROOT, path.basename(String(name)));
  if (!p.startsWith(ROOT + path.sep)) throw new Error('yol');
  return p;
}

/** Birimden yukarı doğru: kendisi veya ilk logolu üst birim (birim logosu) ve Bakanlık kaydı (varsa logolu). */
async function logoZinciri(orgId) {
  const hepsi = await Organization.find().select('ad kademe ust logo').lean();
  const map = new Map(hepsi.map(o => [String(o._id), o]));
  let birim = null, bakanlik = null, c = map.get(String(orgId)), g = 0;
  while (c && g++ < 20) {
    if (c.kademe === 'bakanlik') { if (!bakanlik) bakanlik = c; }
    else if (!birim && c.logo && c.logo.yol) birim = c;
    c = c.ust ? map.get(String(c.ust)) : null;
  }
  if (!bakanlik) bakanlik = hepsi.find(o => o.kademe === 'bakanlik') || null;
  const var_ = o => (o && o.logo && o.logo.yol ? { _id: o._id, ad: o.ad } : null);
  return { bakanlik: var_(bakanlik), bakanlikKaydi: bakanlik ? { _id: bakanlik._id, ad: bakanlik.ad } : null, birim: var_(birim) };
}

/** Çıktı türüne göre gösterilecek logolar + eksik uyarıları */
async function cikti(tur, orgId) {
  const k = KURALLAR[tur] || KURALLAR.liste;
  const z = await logoZinciri(orgId);
  const r = { kural: k, bakanlik: k.bakanlik === 'yok' ? null : z.bakanlik, birim: k.birim === 'yok' ? null : z.birim, uyari: null, bakanlikKaydi: z.bakanlikKaydi };
  if (k.bakanlik === 'zorunlu' && !z.bakanlik) r.uyari = 'bakanlik_eksik';
  return r;
}

module.exports = { KURALLAR, saveLogo, removeFile, absPath, logoZinciri, cikti, ROOT };
