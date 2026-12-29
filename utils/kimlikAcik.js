'use strict';
/**
 * /k/<kod> herkese açık kimlik doğrulama sayfasının verisi.
 * Gösterilen: ad soyad, fotoğraf, ünvan, kan grubu, amatör telsiz çağrı kodu, çalıştığı birim/kurum, ekip ve görevleri,
 * kişisel akreditasyonlar, AKE ve il/bölge/enstitü müdürlüğü iletişim bilgileri, varsa aktif görev.
 * ASLA gösterilmez: T.C./pasaport no, kişisel telefon/e-posta/adres, doğum tarihi, acil durum kişisi, belgeler, notlar.
 * Pasif (ayrılmış) kişide kişi bilgisi hiç döndürülmez.
 */
const Personel = require('../models/Personel');
const Organization = require('../models/Organization');
const BirimTuru = require('../models/BirimTuru');
const EkipUyelik = require('../models/EkipUyelik');
const Akreditasyon = require('../models/Akreditasyon');
const Ayar = require('../models/Ayar');
const EgitimTuru = require('../models/EgitimTuru');
const PersonelEgitim = require('../models/PersonelEgitim');
const A = require('./akreditasyon');
const K = require('./kimlik');

const bos = o => ({ telefon: (o && o.telefon) || '', email: (o && o.email) || '', adres: (o && o.adres) || '' });
const doluMu = i => !!(i && (i.telefon || i.email || i.adres));

/**
 * Aktif görev (operasyon): operasyon takibi modülü yapılınca burası bağlanır ve { ad, yer, baslangic } döndürür.
 * Şimdilik görev kaydı bulunmadığından null.
 */
async function aktifGorev(/* personelId */) { return null; }

/** Kod → sayfa verisi. Dönüş: null (kayıt yok) | { gecersiz: true } (pasif kişi) | tam veri */
async function kartVerisi(kod, bugun = new Date()) {
  if (!K.kodGecerli(kod)) return null;
  const p = await Personel.findOne({ kimlikKodu: kod }).lean();
  if (!p) return null;
  if (p.aktif === false) return { gecersiz: true };

  const [hepsi, turler] = await Promise.all([
    Organization.find().select('ad antetAdi kisaAd kademe birimTuru ust telefon email adres aktif').lean(),
    BirimTuru.find().select('sonek').lean(),
  ]);
  const map = new Map(hepsi.map(o => [String(o._id), o]));
  const turMap = new Map(turler.map(x => [String(x._id), x]));
  const yukari = (id, kademe) => { let o = id ? map.get(String(id)) : null, h = 0; while (o && o.kademe !== kademe && h++ < 20) o = o.ust ? map.get(String(o.ust)) : null; return o && o.kademe === kademe ? o : null; };

  const ake = yukari(p.orgId, 'ake');
  const mud = ake ? yukari(ake.ust, 'il_bolge') : null;
  const tur = ake && ake.birimTuru ? turMap.get(String(ake.birimTuru)) : null;
  const uyariGun = await Ayar.al('akrUyariGun', Ayar.VARSAYILAN.akrUyariGun);

  const [uyelikler, akrler, gorev, acikTurler, egKayit] = await Promise.all([
    EkipUyelik.find({ personel: p._id, aktif: true }).populate('gorevler', 'ad sira').lean(),
    Akreditasyon.find({ hedef: 'kisi', personel: p._id, aktif: true, durum: { $in: ['aktif', 'askida'] } }).populate('hizmetAlani', 'ad').lean(),
    aktifGorev(p._id),
    EgitimTuru.find({ karekodda: true, aktif: true }).select('ad sira').lean(),
    PersonelEgitim.find({ personel: p._id, aktif: true }).select('tur tarih gecerlilik').lean(),
  ]);
  // Yalnız "karekodda göster" işaretli türlerin GEÇERLİ en yeni kaydı; ad, tarih ve geçerlilik dışında bir şey taşınmaz
  const egitimler = [];
  for (const tr of (acikTurler || []).sort((a, b) => (a.sira || 100) - (b.sira || 100) || a.ad.localeCompare(b.ad, 'tr'))) {
    const gecerli = (egKayit || []).filter(e => String(e.tur) === String(tr._id) && (!e.gecerlilik || new Date(e.gecerlilik) >= bugun))
      .sort((a, b) => new Date(b.tarih) - new Date(a.tarih))[0];
    if (gecerli) egitimler.push({ ad: tr.ad, tarih: gecerli.tarih, gecerlilik: gecerli.gecerlilik || null });
  }

  const ekipler = uyelikler.map(u => map.get(String(u.org))).map((o, i) => o && o.aktif !== false ? {
    ad: o.kisaAd && o.kisaAd !== o.ad ? `${o.ad} (${o.kisaAd})` : o.ad,
    gorevler: (uyelikler[i].gorevler || []).sort((a, b) => (a.sira || 100) - (b.sira || 100)).map(g => g.ad),
  } : null).filter(Boolean).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));

  return {
    p: {
      id: p._id, adSoyad: `${p.ad} ${p.soyad}`.toLocaleUpperCase('tr-TR'), unvan: p.unvan || '', kanGrubu: p.kanGrubu || '',
      telsiz: p.telsizCagriKodu || '', calistigiYer: p.calistigiYer || '', fotoVar: !!(p.foto && p.foto.yol),
    },
    gorev,
    ekipler,
    egitimler,
    akrler: akrler.map(a => ({ alan: a.hizmetAlani ? a.hizmetAlani.ad : '', duzey: a.duzey || '', bitis: a.bitis, ...A.gorunen(a, uyariGun, bugun) }))
      .sort((a, b) => a.alan.localeCompare(b.alan, 'tr')),
    birim: ake ? { tamAd: BirimTuru.adOlustur(ake.ad, tur && tur.sonek), antet: ake.antetAdi || '' } : null,
    mudurluk: mud ? { ad: Organization.resmiAd(mud, turMap), ...bos(mud) } : null,
    akeIletisim: ake && doluMu(bos(ake)) ? { ad: ake.antetAdi || Organization.resmiAd(ake, turMap), ...bos(ake) } : null,
  };
}

module.exports = { kartVerisi, aktifGorev, doluMu };
