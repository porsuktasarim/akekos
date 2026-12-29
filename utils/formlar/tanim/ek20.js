'use strict';
const { m, satir, h, p, bitir } = require('../dsl');
const c = (id, e, hh = 70) => satir(m(id, e, 1, { giris: 'cok', h: hh }));
module.exports = bitir({
  kod: 'ek20', ek: 'EK-20', baslik: 'Kentsel Arama ve Kurtarma Ekibi Görev Sonrası Raporu', cok: false,
  giris: 'Her görev sonrasında ekibin 30 gün içinde hazırlaması ve konuşlu bulunduğu ildeki İl Afet ve Acil Durum Müdürlüğüne teslim etmesi gereken rapordur.',
  duzen: [
    p('Rapor, görevin bitiminden sonraki 30 gün içinde hazırlanır ve ekibin konuşlu bulunduğu ildeki İl Afet ve Acil Durum Müdürlüğüne teslim edilir.'),
    satir(m('ekip_adi', '1. Ekibin adı', 1), m('gorev', '2. Görev', 1)),
    c('genel', '3. Genel değerlendirme'), c('hazirlik', '4. Hazırlık'), c('seferberlik', '5. Seferberlik'),
    h('6. Operasyonlar'),
    c('op_koordinasyon', '6.1 İl AADYM / AKKM ile koordinasyon', 54), c('op_isbirligi', '6.2 Diğer ekiplerle işbirliği', 54), c('op_ussu', '6.3 Harekât üssü', 54),
    c('op_yonetim', '6.4 Ekip yönetimi', 54), c('op_lojistik', '6.5 Lojistik', 54), c('op_arama', '6.6 Arama', 54), c('op_kurtarma', '6.7 Kurtarma', 54), c('op_tibbi', '6.8 Tıbbi', 54),
    c('sonlandirma', '7. Seferberliğin sonlandırılması'), c('dersler', '8. Alınan dersler'), c('oneriler', '9. Öneriler'),
    satir(m('temin_eden', '10. Bilgileri temin eden', 1), m('irtibat', '11. İrtibat bilgileri', 1)),
  ],
  onDoldur: (op) => ({ ekip_adi: op.ekipAdi || '' }),
});
