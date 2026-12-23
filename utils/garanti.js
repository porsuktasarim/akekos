'use strict';
/** Garanti durumu: garantiBitis tarihine göre. Uyarı süresi sabit (ileride Ayarlar'dan). */
const UYARI_GUN = 60;
const GUN = 86400000;

function garantiDurum(bitis, simdi = new Date()) {
  if (!bitis) return { durum: 'yok', gun: null };
  const gun = Math.ceil((new Date(bitis) - simdi) / GUN);
  if (gun < 0) return { durum: 'bitti', gun };
  return { durum: gun <= UYARI_GUN ? 'yaklasan' : 'devam', gun };
}

/** Liste süzgeci: devam | yaklasan | bitti | yok */
function garantiFiltre(deger, simdi = new Date()) {
  const sinir = new Date(simdi.getTime() + UYARI_GUN * GUN);
  if (deger === 'devam')    return { garantiBitis: { $gte: simdi } };
  if (deger === 'yaklasan') return { garantiBitis: { $gte: simdi, $lte: sinir } };
  if (deger === 'bitti')    return { garantiBitis: { $lt: simdi, $ne: null } };
  if (deger === 'yok')      return { garantiBitis: null };
  return null;
}

module.exports = { UYARI_GUN, garantiDurum, garantiFiltre };
