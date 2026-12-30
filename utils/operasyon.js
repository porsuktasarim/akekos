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

/** Kadro satırının rolleri (eski tek rol alanı da okunur) */
const kadroRolleri = k => ((k.roller && k.roller.length) ? k.roller : (k.rol ? [k.rol] : []));

const SONUCLAR = ['geliyor', 'ulasilamadi', 'gelemez'];

/**
 * Süreç: operasyonun sıralı aşamaları ve her aşamadaki işler.
 *  tip: 'sayfa' (sistem sayfası) | 'form' (AFAD formu; kod = form kodu) | 'yakinda' (henüz eklenmedi)
 */
const ASAMALAR = [
  { kod: 'baslangic',   ogeler: [{ k: 'genel', tip: 'sayfa' }] },
  { kod: 'toplanma',    ogeler: [{ k: 'cagri', tip: 'sayfa' }, { k: 'katilim', tip: 'sayfa' }] },
  { kod: 'hazirlik',    ogeler: [{ k: 'kadro', tip: 'sayfa' }, { k: 'ek3', tip: 'form' }, { k: 'etkilenen', tip: 'form' }, { k: 'ek13', tip: 'form' }, { k: 'brifing_teblig', tip: 'form' }, { k: 'saglik_kkd', tip: 'form' }, { k: 'manifesto', tip: 'sayfa' }, { k: 'ek2', tip: 'form' }] },
  { kod: 'intikal',     ogeler: [{ k: 'ceride', tip: 'sayfa' }] },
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
    manifesto: () => ((op.kadro || []).length ? 'var' : 'bos'),
    ceride: () => (!cd.length ? 'bos' : cd.filter(c => c.kod).length >= CERIDE.length ? 'tamam' : 'kismi'),
  };
  return ASAMALAR.map(a => ({
    kod: a.kod,
    ogeler: a.ogeler.map(o => {
      if (o.tip === 'sayfa') return { ...o, durum: sayfaDurum[o.k](), href: `/operations/${op._id}/s/${o.k}`, sayac: o.k === 'katilim' && cg.length ? `${cg.filter(c => c.geldiZamani).length}/${cg.length}` : o.k === 'cagri' && cg.length ? `${cg.filter(c => c.sonuc).length}/${cg.length}` : '' };
      if (o.tip === 'form') {
        const k = (formlar || []).filter(f => f.kod === o.k);
        return { ...o, durum: k.length ? 'var' : 'bos', kayitlar: k.map(f => ({ id: String(f._id), baslik: f.baslik || '', href: `/operations/${op._id}/forms/${f._id}` })), href: `/operations/${op._id}/b/${o.k}` };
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

/**
 * Ortak veri: operasyonda bir bilgi herhangi bir belgede girildiyse aynı bilgiyi soran diğer belgelerde ön dolu gelir (değiştirilebilir).
 * ORTAK_ID: her belgede aynı anlama gelen alan adları; ORTAK_GRUP: farklı adlı ama aynı bilgi olan alanlar [form kodu, alan].
 */
const ORTAK_ID = ['dolduran_isim', 'dolduran_unvan', 'ekip_adi', 'ekip_kodu', 'ekip_no', 'sektor', 'yetkili', 'yetkili_unvan'];
const ORTAK_GRUP = [
  [['boo_kurulum', 'alan_m2'], ['boo_kamp', 'kamp_alani'], ['ek3', 'ussu_m2']],
  [['boo_kurulum', 'gps_enlem'], ['ek3', 'ussu_enlem']],
  [['boo_kurulum', 'gps_boylam'], ['ek3', 'ussu_boylam']],
  [['boo_kurulum', 'yer'], ['ek3', 'ussu_adres']],
  [['boo_kurulum', 'ussu_sorumlusu'], ['boo_nobet', 'amir']],
];
/** (kod, alan) ile aynı bilgiyi taşıyan [kod, alan] çiftleri; tum: tüm form tanımları ({kod, alanlar}) */
function esdegerler(kod, id, tum) {
  const g = ORTAK_GRUP.find(x => x.some(([k, a]) => k === kod && a === id));
  const out = g ? g.filter(([k, a]) => !(k === kod && a === id)) : [];
  if (ORTAK_ID.includes(id)) for (const t of tum) if (t.kod !== kod && t.alanlar.some(a => a.id === id)) out.push([t.kod, id]);
  return out;
}
/** Yeni formun boş alanlarını operasyondaki diğer formlardan doldurur. mevcut: [{kod, degerler}] */
function ortakDoldur(tanim, degerler, mevcut, tum) {
  const out = { ...degerler };
  for (const a of tanim.alanlar) {
    if (out[a.id] !== undefined && out[a.id] !== '') continue;
    for (const [k, id] of esdegerler(tanim.kod, a.id, tum)) {
      const f = mevcut.find(x => x.kod === k && x.degerler && x.degerler[id] !== undefined && x.degerler[id] !== '');
      if (f) { out[a.id] = f.degerler[id]; break; }
    }
  }
  return out;
}
/** Kaydedilen formdaki dolu değerleri, diğer formların BOŞ alanlarına yayar; değişen formları döndürür: [{form, degerler}] */
function ortakYay(kod, degerler, mevcut, tum) {
  const degisen = new Map();
  for (const [id, v] of Object.entries(degerler)) {
    if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue;
    for (const [k, hid] of esdegerler(kod, id, tum)) {
      for (const f of mevcut.filter(x => x.kod === k)) {
        const d = degisen.get(String(f._id)) || { form: f, degerler: { ...(f.degerler || {}) } };
        if (d.degerler[hid] === undefined || d.degerler[hid] === '') { d.degerler[hid] = v; degisen.set(String(f._id), d); }
      }
    }
  }
  return [...degisen.values()];
}

module.exports = { kadroRolleri, ortakDoldur, ortakYay, SONUCLAR, ASAMALAR, surec, ekipKimligi, DURUMLAR, CERIDE, ROLLER, formKaynagi, degerleriAyikla };
