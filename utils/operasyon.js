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

const SONUCLAR = ['geliyor', 'ulasilamadi', 'gelemez'];

/**
 * Süreç: operasyonun sıralı aşamaları ve her aşamadaki işler.
 *  tip: 'sayfa' (sistem sayfası) | 'form' (AFAD formu; kod = form kodu) | 'yakinda' (henüz eklenmedi)
 */
const ASAMALAR = [
  { kod: 'baslangic',   ogeler: [{ k: 'genel', tip: 'sayfa' }] },
  { kod: 'toplanma',    ogeler: [{ k: 'cagri', tip: 'sayfa' }, { k: 'katilim', tip: 'sayfa' }] },
  { kod: 'hazirlik',    ogeler: [{ k: 'kadro', tip: 'sayfa' }, { k: 'ek3', tip: 'form' }, { k: 'etkilenen', tip: 'form' }, { k: 'ek13', tip: 'form' }, { k: 'brifing_teblig', tip: 'yakinda' }, { k: 'saglik_kkd', tip: 'yakinda' }, { k: 'manifesto', tip: 'yakinda' }] },
  { kod: 'intikal',     ogeler: [{ k: 'ceride', tip: 'sayfa' }, { k: 'telsiz', tip: 'yakinda' }] },
  { kod: 'boo',         ogeler: [{ k: 'boo_kurulum', tip: 'form' }, { k: 'boo_nobet', tip: 'form' }, { k: 'boo_giris_cikis', tip: 'form' }, { k: 'boo_kamp', tip: 'form' }, { k: 'boo_lojistik', tip: 'form' }, { k: 'boo_saglik', tip: 'form' }, { k: 'boo_yemekhane', tip: 'form' }, { k: 'boo_sanitasyon', tip: 'form' }, { k: 'boo_telsiz', tip: 'form' }] },
  { kod: 'calisma',     ogeler: [{ k: 'ek4', tip: 'form' }, { k: 'ek5', tip: 'form' }, { k: 'ek6', tip: 'form' }, { k: 'ek10', tip: 'form' }, { k: 'ek14', tip: 'form' }] },
  { kod: 'sonlandirma', ogeler: [{ k: 'ek18', tip: 'form' }, { k: 'ek19', tip: 'form' }, { k: 'ek20', tip: 'form' }, { k: 'kayipzayi', tip: 'form' }] },
];

/** Süreç panelinin verisi (saf): her işin durumu bos | kismi | tamam | var */
function surec(op, formlar) {
  const cg = op.cagri || [], cd = op.ceride || [];
  const sayfaDurum = {
    genel: () => 'tamam',
    cagri: () => (!cg.length ? 'bos' : cg.every(c => c.sonuc) ? 'tamam' : 'kismi'),
    katilim: () => (!cg.length ? 'bos' : cg.every(c => c.geldiZamani) ? 'tamam' : cg.some(c => c.geldiZamani) ? 'kismi' : 'bos'),
    kadro: () => ((op.kadro || []).length ? 'tamam' : 'bos'),
    ceride: () => (!cd.length ? 'bos' : cd.filter(c => c.kod).length >= CERIDE.length ? 'tamam' : 'kismi'),
  };
  return ASAMALAR.map(a => ({
    kod: a.kod,
    ogeler: a.ogeler.map(o => {
      if (o.tip === 'sayfa') return { ...o, durum: sayfaDurum[o.k](), href: `/operations/${op._id}/s/${o.k}`, sayac: o.k === 'katilim' && cg.length ? `${cg.filter(c => c.geldiZamani).length}/${cg.length}` : o.k === 'cagri' && cg.length ? `${cg.filter(c => c.sonuc).length}/${cg.length}` : '' };
      if (o.tip === 'form') {
        const k = (formlar || []).filter(f => f.kod === o.k);
        return { ...o, durum: k.length ? 'var' : 'bos', kayitlar: k.map(f => ({ id: String(f._id), baslik: f.baslik || '', href: `/operations/${op._id}/forms/${f._id}` })), href: `/operations/${op._id}/s/formlar#${o.k}` };
      }
      return { ...o, durum: 'yok' };
    }),
  }));
}

/** Ekip kimliği: ülke kodu TUR, ekip no = bağlı AKE'nin kısa adı (yoksa AKE adı) */
function ekipKimligi(ekip, orgMap) {
  let c = ekip, g = 0, ake = null;
  while (c && g++ < 20) { if (c.kademe === 'ake') { ake = c; break; } c = c.ust ? orgMap.get(String(c.ust)) : null; }
  return { ekipKodu: 'TUR', ekipNo: ake ? (ake.kisaAd || ake.ad || '') : '' };
}

/** Formların ön doldurma verisi: operasyon kaydından türetilen alanlar */
function formKaynagi(op) {
  return {
    ekipAdi: op.ekipAdi || '', ekipKodu: op.ekipKodu || 'TUR', ekipNo: op.ekipNo || '',
    varisMetni: Y.tarihSaat(op.varisZamani), ayrilisMetni: Y.tarihSaat(op.ayrilisZamani),
    gorevSektorleri: op.gorevSektorleri || '',
    afetTuru: op.afetTuru || '', bolge: op.bolge || '',
    olayTarihi: op.olayZamani ? new Date(op.olayZamani).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }) : '',
    olaySaati: op.olayZamani ? new Date(op.olayZamani).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }) : '',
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

module.exports = { SONUCLAR, ASAMALAR, surec, ekipKimligi, DURUMLAR, CERIDE, ROLLER, formKaynagi, degerleriAyikla };
