'use strict';
/** Operasyon Takibi sabitleri ve yardımcıları. Metinler lang/tr.js içindedir; burada yalnız anahtarlar durur. */
const Y = require('./formlar/yardimci');

const DURUMLAR = ['hazirlik', 'seferberlik', 'intikal', 'kamp', 'calisma', 'demobilizasyon', 'rapor', 'kapali'];

/** Görev ceridesi adımları (sıra önemlidir) */
const CERIDE = ['afet_zamani', 'ihbar', 'haberlesme_zinciri', 'il_afad_iletisim', 'brifing', 'saglik_tarama', 'kisisel_malzeme', 'yakit',
  'lojistik_yukleme', 'son_kontrol', 'intikal_baslangic', 'cikis_bildirimi', 'mola1_bildirim', 'mola1', 'mola2_bildirim', 'mola2',
  'varis', 'varis_bildirimi', 'kamp_koordinat', 'kamp_hareket', 'kamp_varis_bildirimi', 'enkaz_koordinat', 'enkaz_hareket', 'enkaz_onay',
  'hazmat', 'guvenlik', 'arama', 'afetzede_tespit', 'kurtarma', 'sedye', 'teslim', 'koordinasyon_bilgi', 'calisma_sonu', 'kamp_donus', 'koordinasyon_bilgi2'];

/** Göreve özel roller (kişiye bağlı değil, operasyona bağlıdır) */
const ROLLER = ['ekip_lideri', 'lider_yardimcisi', 'hazmat', 'lojistik', 'planlama', 'guvenlik', 'ulastirma', 'medikal', 'tatkon',
  'arama_kurtarma', 'kamp_guvenligi', 'jenerator', 'yedek'];

/** Formların ön doldurma verisi: operasyon kaydından türetilen alanlar */
function formKaynagi(op) {
  return {
    ekipAdi: op.ekipAdi || '', ekipKodu: op.ekipKodu || 'TUR', ekipNo: op.ekipNo || '',
    varisMetni: Y.tarihSaat(op.varisZamani), ayrilisMetni: Y.tarihSaat(op.ayrilisZamani),
    gorevSektorleri: op.gorevSektorleri || '',
  };
}

/** Form alanı değerlerini tanıma göre temizler (yalnız tanımlı alanlar, metin kısaltma) */
function degerleriAyikla(tanim, govde) {
  const out = {};
  for (const a of tanim.alanlar) {
    const ham = govde[a.id];
    if (a.tur === 'sec') {
      const izinli = Object.keys(a.secenekler || {});
      const l = (Array.isArray(ham) ? ham : ham ? [ham] : []).map(String).filter(x => izinli.includes(x));
      if (l.length) out[a.id] = a.coklu ? l : l[0];
    } else if (a.giris === 'secim') {
      if ((a.secenekler || []).includes(String(ham || ''))) out[a.id] = String(ham);
    } else {
      const v = String(ham == null ? '' : ham).trim().slice(0, a.tur === 'cok' ? 2000 : 300);
      if (v) out[a.id] = v;
    }
  }
  return out;
}

module.exports = { DURUMLAR, CERIDE, ROLLER, formKaynagi, degerleriAyikla };
