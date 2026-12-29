'use strict';
const AY3 = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA'];
const iki = n => String(n).padStart(2, '0');

function tarihParca(v) {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(/^\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v).slice(0, 10) + 'T12:00:00' : v);
  return isNaN(d) ? null : d;
}
/** '2026-12-29' → ['29','ARA'] (GG-AAA) */
const gunAy = v => { const d = tarihParca(v); return d ? [iki(d.getDate()), AY3[d.getMonth()]] : []; };
/** → ['29','ARA','2026'] */
const gunAyYil = v => { const d = tarihParca(v); return d ? [iki(d.getDate()), AY3[d.getMonth()], String(d.getFullYear())] : []; };
/** '14:30' → ['14','30'] */
const saatDk = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? [iki(m[1]), m[2]] : []; };
/** 'gg.aa.yyyy ss:dd' */
function tarihSaat(v) {
  const d = tarihParca(v); if (!d) return '';
  return `${iki(d.getDate())}.${iki(d.getMonth() + 1)}.${d.getFullYear()}` + (String(v).length > 10 ? ` ${iki(d.getHours())}:${iki(d.getMinutes())}` : '');
}
const gunAyYilMetin = v => { const d = tarihParca(v); return d ? `${iki(d.getDate())}.${iki(d.getMonth() + 1)}.${d.getFullYear()}` : ''; };
/** 3 basamaklı kutulara sağa yaslı rakamlar: 27 → ['', '2', '7'] */
const rakamlar = (adet) => v => { const s = String(v == null ? '' : v).replace(/\D/g, '').slice(-adet); return Array(adet - s.length).fill('').concat(s.split('')); };

module.exports = { AY3, gunAy, gunAyYil, saatDk, tarihSaat, gunAyYilMetin, rakamlar, tarihParca };
