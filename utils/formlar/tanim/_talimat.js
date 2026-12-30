'use strict';
const { m, satir, p, bitir } = require('../dsl');
/** Talimat belgesi: maddeler çıktıda sıralı ve iri yazılır (başında "!" olan satır numarasız). Metin Ayarlar'dan / ekip sayfasından değiştirilebilir (utils/talimat.js). */
function kur(def, maddeler) {
  const t = bitir({
    kod: def.kod, ek: 'TALİMAT', baslik: def.baslik, cok: false, afad: false, giris: def.giris,
    duzen: [
      ...(def.ust || []),
      ...maddeler.map((x, i) => p(x.startsWith('!') ? x.slice(1) : `${i + 1}. ${x}`, { buyuk: true })),
      satir(m('yetkili', 'Yetkili — adı soyadı', 2), m('yetkili_unvan', 'Unvan / görev', 1), m('tarih', 'Tarih', 1, { giris: 'tarih' })),
      p('Yetkili imza: ______________________________'),
    ],
  });
  t.talimat = { varsayilan: def.maddeler };
  t.yeniden = (mm) => kur(def, mm);
  return t;
}
module.exports = def => kur(def, def.maddeler);
