'use strict';
const express      = require('express');
const router       = express.Router();
const Organization = require('../models/Organization');
const Demirbase    = require('../models/Demirbase');

router.get('/', async (req, res) => {
  try {
    const [orgSayisi, demirbasSayisi, tkysYok] = await Promise.all([
      Organization.countDocuments({ aktif: true }),
      Demirbase.countDocuments(),
      Demirbase.countDocuments(Demirbase.TKYS_YOK_FILTRE),
    ]);
    res.render('dashboard/index', { orgSayisi, demirbasSayisi, tkysYok });
  } catch (e) {
    res.render('dashboard/index', { orgSayisi: 0, demirbasSayisi: 0, tkysYok: 0 });
  }
});

module.exports = router;
