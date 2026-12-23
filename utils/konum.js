'use strict';
/** Konum (depo/iç birim) yardımcıları: yol metni, alt ağaç, barkod, hareket kaydı. */
const Konum = require('../models/Konum');
const Demirbase = require('../models/Demirbase');
const KonumHareketi = require('../models/KonumHareketi');
const { generateBarcode } = require('./barcode');

const SEP = ' › ';

// Tüm aktif/pasif konumlar için _id → yol metni (kökten kendisine)
async function yolHaritasi() {
  const hepsi = await Konum.find().select('ad ust tip aktif depo').lean();
  const map = new Map(hepsi.map(k => [String(k._id), k]));
  const yol = (k) => { const p = []; let c = k, g = 0; while (c && g++ < 50) { p.unshift(c.ad); c = c.ust ? map.get(String(c.ust)) : null; } return p.join(SEP); };
  return { map, yol, hepsi };
}

// Seçim listeleri için: [{_id, yol, tip}] — yol sırasıyla, yalnız aktif
async function seciliListe() {
  const { hepsi, yol } = await yolHaritasi();
  return hepsi.filter(k => k.aktif !== false).map(k => ({ _id: k._id, tip: k.tip, yol: yol(k) }))
    .sort((a, b) => a.yol.localeCompare(b.yol, 'tr'));
}

async function yolOf(id) {
  if (!id) return '';
  const { map, yol } = await yolHaritasi();
  const k = map.get(String(id));
  return k ? yol(k) : '';
}

// Bir konum ve altındakilerin _id'leri
async function altAgacIdleri(id) {
  const hepsi = await Konum.find().select('ust').lean();
  const cocuk = new Map();
  hepsi.forEach(k => { const u = k.ust ? String(k.ust) : ''; if (!cocuk.has(u)) cocuk.set(u, []); cocuk.get(u).push(String(k._id)); });
  const sonuc = []; const kuyruk = [String(id)];
  while (kuyruk.length) { const c = kuyruk.shift(); sonuc.push(c); (cocuk.get(c) || []).forEach(x => kuyruk.push(x)); }
  return sonuc;
}

// Ekipman ve konumlar aynı barkod uzayını paylaşır (/e/<kod> ikisini de bulur): çakışmasız üret
async function benzersizBarkod(prefix) {
  let b;
  do { b = generateBarcode(prefix); }
  while (await Demirbase.exists({ barkod: b }) || await Konum.exists({ barkod: b }) || await require('../models/Sarf').exists({ barkod: b }) || await require('../models/Aksesuar').exists({ barkod: b }));
  return b;
}

async function hareketKaydet(o) {
  const kaynakYol = o.kaynak ? await yolOf(o.kaynak) : '';
  const hedefYol  = o.hedef ? await yolOf(o.hedef) : '';
  return KonumHareketi.create({ ...o, kaynakYol: o.kaynakYol ?? kaynakYol, hedefYol: o.hedefYol ?? hedefYol });
}

module.exports = { SEP, yolHaritasi, seciliListe, yolOf, altAgacIdleri, benzersizBarkod, hareketKaydet };
