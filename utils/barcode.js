'use strict';
/**
 * Barkod üretici — <BİRİM-SLUG>-XXXXX (ör. 340100-H8J2G)
 * Ön ek, ekipmanın kayıt anındaki birimin slug'ıdır; ekipman başka birime devredilse de
 * barkod değişmez. Birimin slug'ı yoksa AKE kullanılır. QR kod olarak da kullanılır.
 * Sondaki 5 karakter (A-Z, 0-9) rastgeledir; kayıtta benzersizlik ayrıca denetlenir.
 */
function prefixOf(org) {
  const s = org && org.slug ? String(org.slug).replace(/[^A-Za-z0-9]/g, '').toUpperCase() : '';
  return s || 'AKE';
}

function randPart() {
  let r = '';
  while (r.length < 5) r += Math.random().toString(36).substring(2).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return r.substring(0, 5);
}

function generateBarcode(prefix) {
  const p = prefix ? String(prefix).replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'AKE' : 'AKE';
  return `${p}-${randPart()}`;
}

// Eski biçim: <ÖNEK>-YYYYMMDD-XXXXX → yeni biçim: <birim slug>-XXXXX (rastgele kısım korunur)
const ESKI = /^([A-Z0-9]+)-\d{8}-([A-Z0-9]{5})$/;
function convertOld(barkod, org) {
  const m = ESKI.exec(String(barkod || ''));
  return m ? `${prefixOf(org)}-${m[2]}` : null;
}

module.exports = { generateBarcode, prefixOf, convertOld };
