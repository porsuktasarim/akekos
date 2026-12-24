const mongoose = require('mongoose');

// İl plaka kodları
const IL_KODLARI = {
  'Adana':1,'Adıyaman':2,'Afyonkarahisar':3,'Ağrı':4,'Amasya':5,
  'Ankara':6,'Antalya':7,'Artvin':8,'Aydın':9,'Balıkesir':10,
  'Bilecik':11,'Bingöl':12,'Bitlis':13,'Bolu':14,'Burdur':15,
  'Bursa':16,'Çanakkale':17,'Çankırı':18,'Çorum':19,'Denizli':20,
  'Diyarbakır':21,'Edirne':22,'Elazığ':23,'Erzincan':24,'Erzurum':25,
  'Eskişehir':26,'Gaziantep':27,'Giresun':28,'Gümüşhane':29,'Hakkari':30,
  'Hatay':31,'Isparta':32,'Mersin':33,'İstanbul':34,'İzmir':35,
  'Kars':36,'Kastamonu':37,'Kayseri':38,'Kırklareli':39,'Kırşehir':40,
  'Kocaeli':41,'Konya':42,'Kütahya':43,'Malatya':44,'Manisa':45,
  'Kahramanmaraş':46,'Mardin':47,'Muğla':48,'Muş':49,'Nevşehir':50,
  'Niğde':51,'Ordu':52,'Rize':53,'Sakarya':54,'Samsun':55,
  'Siirt':56,'Sinop':57,'Sivas':58,'Tekirdağ':59,'Tokat':60,
  'Trabzon':61,'Tunceli':62,'Şanlıurfa':63,'Uşak':64,'Van':65,
  'Yozgat':66,'Zonguldak':67,'Aksaray':68,'Bayburt':69,'Karaman':70,
  'Kırıkkale':71,'Batman':72,'Şırnak':73,'Bartın':74,'Ardahan':75,
  'Iğdır':76,'Yalova':77,'Karabük':78,'Kilis':79,'Osmaniye':80,'Düzce':81,
};

// Kademe tanımları
// 0: Bakanlık   — slug yok
// 1: Taşra      — slug yok
// 2: İl/Bölge   — slug yok
// 3: AKE        — slug: [il 2h][ake sira 2h][00]
// 4: Alt Birim  — slug: [il 2h][ake sira 2h][alt sira 2h]
const KADEME = ['bakanlik', 'tasra', 'il_bolge', 'ake', 'alt_birim'];

const KADEME_ETIKET = {
  bakanlik:  'Bakanlık',
  tasra:     'Genel Müdürlük / Taşra / Enstitü',
  il_bolge:  'İl / Bölge / Enstitü',
  ake:       'AKE (Arama Kurtarma Ekibi)',
  alt_birim: 'Alt Birim',
};

// Tür: tasra kademesi → genel_mudurluk | tasra | enstitu ; il_bolge kademesi → il | bolge | enstitu
const TUR_ETIKET = {
  genel_mudurluk: 'Genel Müdürlük', tasra: 'Taşra (İl Müdürlükleri)', enstitu: 'Enstitü', il: 'İl', bolge: 'Bölge',
};
const TURLER = { tasra: ['genel_mudurluk', 'tasra', 'enstitu'], il_bolge: ['il', 'bolge', 'enstitu'] };

const OrgSchema = new mongoose.Schema({
  ad:        { type: String, required: true, trim: true },
  kademe:    { type: String, enum: KADEME, required: true },
  ust:       { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },

  // Merkez adres ili — il_bolge, ake, alt_birim için zorunlu
  merkezIl:  {
    type: String,
    trim: true,
    validate: {
      validator: function(v) {
        const zorunlu = ['il_bolge', 'ake', 'alt_birim'];
        if (zorunlu.includes(this.kademe)) return !!v;
        return true;
      },
      message: 'Merkez adres ili seçilmesi zorunludur.',
    },
  },

  // Slug: sadece AKE (kademe 3) ve Alt Birim (kademe 4) için otomatik atanır
  slug:      { type: String, trim: true, unique: true, sparse: true },

  tur:       { type: String, enum: ['genel_mudurluk', 'tasra', 'enstitu', 'il', 'bolge'] },
  antetAdi:  { type: String, trim: true },   // isteğe bağlı: antette/künyede AKE adının yerine aynen yazılır
  kisaAd:    { type: String, trim: true },   // kısa ad (ör. İSTAR); ad alanı tam addır
  adres:     { type: String, trim: true },
  telefon:   { type: String, trim: true },
  email:     { type: String, trim: true, lowercase: true },
  aciklama:  { type: String, trim: true },
  logo:      { yol: { type: String, default: '' }, tarih: { type: Date } },   // uploads/logos/ altındaki dosya adı
  aktif:     { type: Boolean, default: true },
}, { timestamps: true });

// Tür boşsa üst birimden çıkar: İl Müdürlükleri altı → il, Genel Müdürlük altı → bölge
OrgSchema.pre('validate', async function(next) {
  try {
    if (this.kademe === 'tasra') {
      if (!this.tur) this.tur = 'tasra';
    } else if (this.kademe === 'il_bolge') {
      if (!this.tur) {
        const ust = this.ust ? await this.constructor.findById(this.ust).select('tur').lean() : null;
        this.tur = ust && ust.tur === 'genel_mudurluk' ? 'bolge' : 'il';
      }
    } else { this.tur = undefined; }
    if (this.tur && !(TURLER[this.kademe] || []).includes(this.tur)) return next(new Error('Bu kademe için geçersiz tür.'));
    next();
  } catch (e) { next(e); }
});

// ---------- Otomatik slug üretimi ----------
OrgSchema.pre('save', async function(next) {
  if (['bakanlik', 'tasra', 'il_bolge'].includes(this.kademe)) return next();
  if (this.slug) return next();

  const Org = this.constructor;

  if (this.kademe === 'ake') {
    const il = await _ustildenIlBul(Org, this.ust);
    const ilKodu = await _ilKoduBul(Org, il, this.merkezIl);

    const ilPrefix = String(ilKodu).padStart(2, '0');
    const mevcutlar = await Org.find({
      kademe: 'ake',
      slug:   { $regex: `^${ilPrefix}` },
    }).sort({ slug: 1 });

    let sira = 1;
    const kullanilan = mevcutlar.map(o => parseInt(o.slug.slice(2, 4)));
    while (kullanilan.includes(sira)) sira++;

    const akeSira = String(sira).padStart(2, '0');
    this.slug = ilPrefix + akeSira + '00';

  } else if (this.kademe === 'alt_birim') {
    const akeOrg = await Org.findById(this.ust);
    if (!akeOrg || akeOrg.kademe !== 'ake') {
      return next(new Error('Alt birimin üstü bir AKE olmalıdır'));
    }
    if (!akeOrg.slug) {
      return next(new Error('Üst AKE henüz slug almamış'));
    }

    const prefix4 = akeOrg.slug.slice(0, 4);
    const kardesler = await Org.find({
      kademe: 'alt_birim',
      slug:   { $regex: `^${prefix4}` },
      _id:    { $ne: this._id },
    }).sort({ slug: 1 });

    let sira = 1;
    const kullanilan = kardesler.map(o => parseInt(o.slug.slice(4, 6)));
    while (kullanilan.includes(sira) || sira === 0) sira++;

    const altSira = String(sira).padStart(2, '0');
    this.slug = prefix4 + altSira;
  }

  next();
});

async function _ustildenIlBul(Org, ustId) {
  if (!ustId) return null;
  const ust = await Org.findById(ustId);
  if (!ust) return null;
  if (ust.kademe === 'il_bolge' || (ust.kademe === 'tasra' && ust.tur === 'enstitu')) return ust;
  return _ustildenIlBul(Org, ust.ust);
}

async function _ilKoduBul(Org, ilOrg, merkezIl) {
  if (merkezIl && IL_KODLARI[merkezIl]) return IL_KODLARI[merkezIl];
  if (ilOrg && ilOrg.merkezIl && IL_KODLARI[ilOrg.merkezIl]) return IL_KODLARI[ilOrg.merkezIl];
  return 0;
}

OrgSchema.statics.IL_KODLARI    = IL_KODLARI;
OrgSchema.statics.KADEME        = KADEME;
OrgSchema.statics.TUR_ETIKET    = TUR_ETIKET;
OrgSchema.statics.TURLER        = TURLER;

/** AKE'nin üstü il/bölge/enstitü kademesi olabilir; doğrudan Bakanlığa bağlı enstitü de olabilir. */
OrgSchema.statics.ustFiltresi = function (kademe) {
  const i = KADEME.indexOf(kademe);
  if (i <= 0) return null;
  if (kademe === 'ake') return { $or: [{ kademe: 'il_bolge' }, { kademe: 'tasra', tur: 'enstitu' }], aktif: true };
  return { kademe: KADEME[i - 1], aktif: true };
};

/** Resmî birim adı: il → "<ad> İl Tarım ve Orman Müdürlüğü"; bölge → "<GM kısa/ad> <bölge adı>"; diğerleri adıyla. */
OrgSchema.statics.resmiAd = function (org, map) {
  if (!org) return '';
  const ad = org.ad || '';
  if (org.kademe === 'ake') return org.antetAdi || (/arama\s*kurtarma/i.test(ad) ? ad : `${ad} Arama Kurtarma Ekibi`);
  // Türü kayıtlı olmayan eski il/bölge kayıtları: üstü Genel Müdürlük ise bölge, değilse il say
  let tur = org.tur;
  if (!tur && org.kademe === 'il_bolge') {
    const u = org.ust && map ? map.get(String(org.ust)) : null;
    tur = u && u.tur === 'genel_mudurluk' ? 'bolge' : 'il';
  }
  org = Object.assign({}, org, { tur });
  if (org.tur === 'il' && !/Müdürlüğü/i.test(ad)) return `${ad} İl Tarım ve Orman Müdürlüğü`;
  if (org.tur === 'bolge') {
    const gm = org.ust && map ? map.get(String(org.ust)) : null;
    const on = gm ? (gm.kisaAd || gm.ad) : '';
    return on && !ad.toLowerCase().includes(String(on).toLowerCase()) ? `${on} ${ad}` : ad;
  }
  return ad;
};
OrgSchema.statics.KADEME_ETIKET = KADEME_ETIKET;

module.exports = mongoose.model('Organization', OrgSchema);
