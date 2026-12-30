'use strict';
/** Talimat metni çözümleme: ekibin kendi metni > sistem (Ayarlar) metni > kodda gömülü varsayılan. */
const Talimat = require('../models/Talimat');

async function kayit(kod, ekip) {
  return Talimat.findOne({ kod, ekip: ekip || null, aktif: true }).sort('-updatedAt').lean();
}
/** @returns {Promise<{maddeler:string[], kaynak:'ekip'|'sistem'|'varsayilan'}>} */
async function cozumle(tanim, ekip) {
  if (ekip) { const e = await kayit(tanim.kod, ekip); if (e && e.maddeler.length) return { maddeler: e.maddeler, kaynak: 'ekip' }; }
  const s = await kayit(tanim.kod, null);
  if (s && s.maddeler.length) return { maddeler: s.maddeler, kaynak: 'sistem' };
  return { maddeler: tanim.talimat.varsayilan, kaynak: 'varsayilan' };
}
/** Talimat tanımıysa çözümlenen metinle yeniden kurar; değilse aynen döner */
async function uygula(tanim, ekip) {
  if (!tanim || !tanim.talimat) return tanim;
  const c = await cozumle(tanim, ekip);
  return c.kaynak === 'varsayilan' ? tanim : tanim.yeniden(c.maddeler);
}
/** Metin alanı (satır satır) → madde listesi */
const satirlardan = s => String(s || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).slice(0, 40).map(x => x.slice(0, 600));

async function kaydet(kod, ekip, maddeler, kim) {
  await Talimat.updateMany({ kod, ekip: ekip || null, aktif: true }, { $set: { aktif: false } });
  if (maddeler.length) await Talimat.create({ kod, ekip: ekip || null, maddeler, guncelleyen: kim || '' });
}
async function varsayilanaDon(kod, ekip) { await Talimat.updateMany({ kod, ekip: ekip || null, aktif: true }, { $set: { aktif: false } }); }

module.exports = { cozumle, uygula, satirlardan, kaydet, varsayilanaDon };
