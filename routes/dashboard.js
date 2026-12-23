'use strict';
const express      = require('express');
const router       = express.Router();
const Organization = require('../models/Organization');
const Demirbase    = require('../models/Demirbase');
const GARANTI      = require('../utils/garanti');
const ISTATISTIK   = require('../utils/istatistik');
const Sarf         = require('../models/Sarf');
const MALZEME      = require('../utils/malzeme');

router.get('/', async (req, res) => {
  try {
    const simdi = new Date(), otuzGun = new Date(Date.now() + 30 * 86400000);
    const [orgSayisi, demirbasSayisi, tkysYok, bakimGecikmis, bakimYaklasan, bakimda, garantiYaklasan, garantiBitti, sarfUyari] = await Promise.all([
      Organization.countDocuments({ aktif: true }),
      Demirbase.countDocuments(),
      Demirbase.countDocuments(Demirbase.TKYS_YOK_FILTRE),
      Demirbase.countDocuments({ sonraBakimTarihi: { $lt: simdi } }),
      Demirbase.countDocuments({ sonraBakimTarihi: { $gte: simdi, $lte: otuzGun } }),
      Demirbase.countDocuments({ durum: 'bakimda' }),
      Demirbase.countDocuments(GARANTI.garantiFiltre('yaklasan')),
      Demirbase.countDocuments(GARANTI.garantiFiltre('bitti')),
      Sarf.countDocuments({ aktif: { $ne: false }, ...MALZEME.sarfUyariFiltre() }),
    ]);
    const ozet = await ISTATISTIK.genelOzet().catch(() => ({ durumSay: {}, kategoriler: [], depolar: [], konumsuz: 0 }));
    res.render('dashboard/index', { ozet, orgSayisi, demirbasSayisi, tkysYok, bakimGecikmis, bakimYaklasan, bakimda, garantiYaklasan, garantiBitti, sarfUyari });
  } catch (e) {
    res.render('dashboard/index', { orgSayisi: 0, demirbasSayisi: 0, tkysYok: 0, bakimGecikmis: 0, bakimYaklasan: 0, bakimda: 0, garantiYaklasan: 0, garantiBitti: 0, sarfUyari: 0, ozet: { durumSay: {}, kategoriler: [], depolar: [], konumsuz: 0 } });
  }
});

module.exports = router;
