'use strict';
/**
 * /e/<kod> — NFC/RFID etiketine yazılan kısa adres.
 * Kod olarak barkod, NFC kimliği veya RFID EPC verilebilir; ekipman detayına yönlendirir.
 * Oturum yoksa giriş sayfasına gider ve girişten sonra buraya döner (app.js kimlik doğrulaması).
 */
const express   = require('express');
const router    = express.Router();
const Demirbase = require('../models/Demirbase');
const Konum     = require('../models/Konum');
const Sarf      = require('../models/Sarf');
const Aksesuar  = require('../models/Aksesuar');

const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

router.get('/:kod', async (req, res) => {
  const kod = String(req.params.kod || '').trim();
  try {
    const re = new RegExp('^' + esc(kod) + '$', 'i');
    const d = await Demirbase.findOne({ $or: [{ barkod: re }, { nfcId: re }, { rfidEpc: re }] }).select('_id').lean();
    if (d) return res.redirect(`/equipment/${d._id}`);
    const k = await Konum.findOne({ $or: [{ barkod: re }, { nfcId: re }, { rfidEpc: re }] }).select('_id').lean();
    if (k) return res.redirect(`/depot/${k._id}`);
    const s = await Sarf.findOne({ $or: [{ barkod: re }, { nfcId: re }, { rfidEpc: re }] }).select('_id').lean();
    if (s) return res.redirect(`/consumables/${s._id}`);
    const a = await Aksesuar.findOne({ $or: [{ barkod: re }, { nfcId: re }, { rfidEpc: re }] }).select('_id').lean();
    if (a) return res.redirect(`/accessories/${a._id}`);
    req.flash('hata', res.locals.t.scan_not_found(kod));
  } catch (e) {
    req.flash('hata', e.message);
  }
  res.redirect('/equipment');
});

module.exports = router;
