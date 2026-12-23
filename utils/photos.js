'use strict';
/**
 * Ekipman fotoğrafları: yükleneni doğrular (gerçekten görsel mi), EXIF yönünü uygular,
 * üstverisini siler, en çok 1600 px JPEG ve 400 px küçük görsel olarak saklar.
 * Dosyalar uploads/equipment/<demirbaşId>/ altında durur; erişim kimlik doğrulamalı rotadan yapılır.
 */
const fs   = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp  = require('sharp');

const ROOT = path.join(__dirname, '..', 'uploads');

async function saveImage(demirbasId, buffer) {
  const dir = path.join(ROOT, 'equipment', String(demirbasId));
  await fs.promises.mkdir(dir, { recursive: true });
  const name = crypto.randomBytes(12).toString('hex');
  const base = sharp(buffer, { failOn: 'error' }).rotate();            // geçersiz görselde hata verir
  await base.clone().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 }).toFile(path.join(dir, name + '.jpg'));
  await base.clone().resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 78 }).toFile(path.join(dir, name + '_t.jpg'));
  return `equipment/${demirbasId}/${name}.jpg`;
}

function absPath(yol, thumb) {
  const p = path.join(ROOT, thumb ? yol.replace(/\.jpg$/, '_t.jpg') : yol);
  if (!p.startsWith(ROOT + path.sep)) throw new Error('yol');          // dizin dışına çıkmayı engelle
  return p;
}

module.exports = { saveImage, absPath, ROOT };
