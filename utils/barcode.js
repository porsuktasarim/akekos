'use strict';
/**
 * Barkod üretici — <BİRİM-SLUG>-YYYYMMDD-RASTGELE (ör. 340100-20261223-H8J2G)
 * Ön ek, ekipmanın kayıt anındaki birimin slug'ıdır; ekipman başka birime devredilse de
 * barkod değişmez. Birimin slug'ı yoksa AKE kullanılır. QR kod olarak da kullanılır.
 */
function prefixOf(org) {
  const s = org && org.slug ? String(org.slug).replace(/[^A-Za-z0-9]/g, '').toUpperCase() : '';
  return s || 'AKE';
}

function generateBarcode(prefix) {
  const p      = prefix ? String(prefix).replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'AKE' : 'AKE';
  const now    = new Date();
  const ymd    = now.getFullYear().toString()
    + String(now.getMonth() + 1).padStart(2, '0')
    + String(now.getDate()).padStart(2, '0');
  const rand   = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `${p}-${ymd}-${rand}`;
}

module.exports = { generateBarcode, prefixOf };
