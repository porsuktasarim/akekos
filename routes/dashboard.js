'use strict';
const express      = require('express');
const router       = express.Router();
const Organization = require('../models/Organization');
const Demirbase    = require('../models/Demirbase');

router.get('/', async (req, res) => {
  try {
    const simdi = new Date(), otuzGun = new Date(Date.now() + 30 * 86400000);
    const [orgSayisi, demirbasSayisi, tkysYok, bakimGecikmis, bakimYaklasan, bakimda] = await Promise.all([
      Organization.countDocuments({ aktif: true }),
      Demirbase.countDocuments(),
      Demirbase.countDocuments(Demirbase.TKYS_YOK_FILTRE),
      Demirbase.countDocuments({ sonraBakimTarihi: { $lt: simdi } }),
      Demirbase.countDocuments({ sonraBakimTarihi: { $gte: simdi, $lte: otuzGun } }),
      Demirbase.countDocuments({ durum: 'bakimda' }),
    ]);
    res.render('dashboard/index', { orgSayisi, demirbasSayisi, tkysYok, bakimGecikmis, bakimYaklasan, bakimda });
  } catch (e) {
    res.render('dashboard/index', { orgSayisi: 0, demirbasSayisi: 0, tkysYok: 0, bakimGecikmis: 0, bakimYaklasan: 0, bakimda: 0 });
  }
});

module.exports = router;
