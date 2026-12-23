'use strict';
/**
 * Ekipman belgeleri (kullanım kılavuzu, yönerge, kitapçık…): uzantı ve (PDF için) içerik denetimi,
 * rastgele adla uploads/equipment/<demirbaşId>/docs/ altına kaydeder. Erişim kimlik doğrulamalı rotadan yapılır.
 */
const fs   = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ROOT } = require('./photos');

const IZINLI = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.txt', '.jpg', '.jpeg', '.png'];
const MIME = { '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };

// Tarayıcı dosya adını latin1 gönderir; UTF-8'e çevir, yol bileşenlerini at
function temizAd(orijinal) {
  let ad = Buffer.from(String(orijinal || ''), 'latin1').toString('utf8');
  if (ad.includes('\uFFFD')) ad = String(orijinal);
  ad = path.basename(ad.replace(/\\/g, '/')).replace(/[\u0000-\u001f"<>|?*:]/g, '').trim();
  return ad.slice(0, 150) || 'belge';
}

async function saveDoc(demirbasId, file) {
  const ad  = temizAd(file.originalname);
  const ext = path.extname(ad).toLowerCase();
  if (!IZINLI.includes(ext)) throw new Error('tür');
  if (ext === '.pdf' && file.buffer.slice(0, 5).toString('latin1') !== '%PDF-') throw new Error('pdf');
  const dir = path.join(ROOT, 'equipment', String(demirbasId), 'docs');
  await fs.promises.mkdir(dir, { recursive: true });
  const name = crypto.randomBytes(12).toString('hex') + ext;
  await fs.promises.writeFile(path.join(dir, name), file.buffer);
  return { ad, yol: `equipment/${demirbasId}/docs/${name}`, boyut: file.size || file.buffer.length };
}

function docPath(yol) {
  const p = path.join(ROOT, yol);
  if (!p.startsWith(ROOT + path.sep)) throw new Error('yol');
  return p;
}

module.exports = { saveDoc, docPath, MIME, IZINLI };
