'use strict';
/** Birim (ekip) renkleri: birim formundan seçilebilir; seçilmediyse kimlikten türetilen sabit bir renk kullanılır. */
const PALET = ['#0d6efd', '#dc3545', '#198754', '#fd7e14', '#6f42c1', '#20c997', '#d63384', '#0dcaf0', '#6610f2', '#ffc107', '#795548', '#607d8b'];
const gecerli = v => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
/** Formdan gelen değeri temizler; geçersiz/boşsa undefined (= otomatik renk) */
const temizle = v => (gecerli(v) ? v.trim().toLowerCase() : undefined);
/** Birimin rengi: seçilmişse o, yoksa kimlikten sabit türetilir */
function rengi(org) {
  if (!org) return '#6c757d';
  if (gecerli(org.renk)) return org.renk.trim().toLowerCase();
  const s = String(org._id || org.ad || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PALET[h % PALET.length];
}
module.exports = { PALET, gecerli, temizle, rengi };
