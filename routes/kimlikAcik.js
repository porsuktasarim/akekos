'use strict';
/**
 * /k/<kod> — kimlik kartındaki karekodun açtığı herkese açık doğrulama sayfası (giriş gerektirmez; app.js'de oturum denetiminden ÖNCE bağlanır).
 *  GET /:kod        sayfa      GET /:kod/foto   fotoğraf (kod geçerli ve kişi aktifse)
 * Kod rastgele ve tahmin edilemez (16 karakter); kayıt yoksa 404. Aynı adresten dakikada çok sayıda geçersiz deneme 429 verir.
 */
const express = require('express');
const Personel = require('../models/Personel');
const KA = require('../utils/kimlikAcik');
const K = require('../utils/kimlik');

const router = express.Router();
const SINIR = 30, PENCERE = 60000;
const deneme = new Map();   // ip → { n, bitis }

function engelli(req) {
  const ip = req.ip || '', now = Date.now();
  const x = deneme.get(ip);
  if (deneme.size > 5000) for (const [k, v] of deneme) if (v.bitis < now) deneme.delete(k);
  return !!x && x.bitis > now && x.n >= SINIR;
}
function hatali(req) {
  const ip = req.ip || '', now = Date.now(), x = deneme.get(ip);
  if (!x || x.bitis < now) deneme.set(ip, { n: 1, bitis: now + PENCERE }); else x.n++;
}

router.use((req, res, next) => {
  res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
  if (engelli(req)) return res.status(429).type('text/plain').send(res.locals.t.k_too_many);
  next();
});

router.get('/:kod/foto', async (req, res) => {
  try {
    if (!K.kodGecerli(req.params.kod)) { hatali(req); return res.status(404).end(); }
    const p = await Personel.findOne({ kimlikKodu: req.params.kod, aktif: { $ne: false } }).select('foto').lean();
    if (!p || !p.foto || !p.foto.yol) { if (!p) hatali(req); return res.status(404).end(); }
    res.type('jpg').sendFile(K.fotoYolu(p._id, p.foto.yol), err => { if (err && !res.headersSent) res.status(404).end(); });
  } catch (e) { res.status(404).end(); }
});

router.get('/:kod', async (req, res) => {
  try {
    const v = await KA.kartVerisi(req.params.kod);
    if (!v) { hatali(req); return res.status(404).render('kimlik/acik', { durum: 'yok', v: null, kod: '', rozet: K.rozetler(), simdi: new Date() }); }
    res.render('kimlik/acik', { durum: v.gecersiz ? 'gecersiz' : 'gecerli', v, kod: req.params.kod, rozet: K.rozetler(), simdi: new Date() });
  } catch (e) { console.error('[kimlik]', e); res.status(500).type('text/plain').send(res.locals.t.k_error); }
});

module.exports = router;
