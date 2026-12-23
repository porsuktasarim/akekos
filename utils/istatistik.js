'use strict';
/** İstatistik blokları: ana sayfa özeti ve ekipmana özel özet. */
const mongoose = require('mongoose');
const Demirbase = require('../models/Demirbase');
const EkipmanTipi = require('../models/EkipmanTipi');
const AnaKategori = require('../models/AnaKategori');
const KONUM = require('./konum');
const GUN = 86400000;

async function genelOzet() {
  const [durum, tipSay, kats, tipler, konumSay, yol] = await Promise.all([
    Demirbase.aggregate([{ $group: { _id: '$durum', n: { $sum: 1 } } }]),
    Demirbase.aggregate([{ $group: { _id: '$ekipmanTipi', n: { $sum: 1 } } }]),
    AnaKategori.find({ aktif: true }).sort('sira').select('ad ikon').lean(),
    EkipmanTipi.find().select('anaKategori').lean(),
    Demirbase.aggregate([{ $group: { _id: '$konumId', n: { $sum: 1 } } }]),
    KONUM.yolHaritasi(),
  ]);
  const durumSay = {}; durum.forEach(x => { durumSay[x._id || 'aktif'] = x.n; });
  const tipKat = new Map(tipler.map(x => [String(x._id), String(x.anaKategori)]));
  const katSay = new Map();
  tipSay.forEach(x => { const k = tipKat.get(String(x._id)); if (k) katSay.set(k, (katSay.get(k) || 0) + x.n); });
  const kategoriler = kats.map(k => ({ ad: k.ad, ikon: k.ikon, n: katSay.get(String(k._id)) || 0 })).filter(k => k.n).sort((a, b) => b.n - a.n);
  // Kök depoya göre toplam; konumsuzlar ayrı
  const depoSay = new Map(); let konumsuz = 0;
  konumSay.forEach(x => {
    if (!x._id) { konumsuz += x.n; return; }
    const k = yol.map.get(String(x._id));
    if (!k) { konumsuz += x.n; return; }
    const kok = String(k.depo || k._id);
    depoSay.set(kok, (depoSay.get(kok) || 0) + x.n);
  });
  const depolar = [...depoSay.entries()].map(([id, n]) => { const k = yol.map.get(id); return { _id: id, ad: k ? k.ad : '?', n }; }).sort((a, b) => b.n - a.n);
  return { durumSay, kategoriler, depolar, konumsuz };
}

/** Tek ekipman için özet: bakım sayıları, bakımda geçen gün, yaş. */
function ekipmanOzet(d, bakimlar) {
  const kapali = bakimlar.filter(b => b.durum === 'kapali');
  const bakimdaGun = kapali.reduce((t, b) => t + Math.max(0, Math.round((new Date(b.kapanisTarihi) - new Date(b.acilisTarihi)) / GUN)), 0);
  const kaynak = d.satinaAlimTarihi || d.createdAt;
  return {
    bakimSayisi: kapali.length,
    garantiBakim: kapali.filter(b => b.garantiKapsaminda).length,
    uygunDegil: kapali.filter(b => b.sonuc === 'uygun_degil').length,
    bakimdaGun,
    yasGun: kaynak ? Math.max(0, Math.floor((Date.now() - new Date(kaynak)) / GUN)) : null,
  };
}

module.exports = { genelOzet, ekipmanOzet };
