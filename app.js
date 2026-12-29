require('dotenv').config();
const express        = require('express');
const path           = require('path');
const session        = require('express-session');
const flash          = require('connect-flash');
const methodOverride = require('method-override');

const connectDB = require('./config/db');
const t         = require('./lang/tr');

const app = express();

connectDB().then(async () => {
  // İlk başlatmada seed verilerini yükle (idempotent)
  try {
    const seedAnaKategoriler = require('./seeds/anaKategori');
    const Organization = require('./models/Organization');
    const exists = await Organization.findOne({ kademe: 'bakanlik' });
    if (!exists) {
      await Organization.create({ ad: 'Tarım ve Orman Bakanlığı', kademe: 'bakanlik' });
      console.log('[Seed] Bakanlık oluşturuldu.');
    }
    await require('./seeds/birimTuru')();
    await require('./seeds/belgeTuru')();
    await require('./seeds/kkdKalemi')();
    await require('./seeds/egitimTuru')();
    await require('./seeds/hizmetAlani')();
    await require('./seeds/ekipGorevi')();
    await seedAnaKategoriler();
    const seedEkipmanTipleri = require('./seeds/ekipmanTipi');
    await seedEkipmanTipleri();
    await require('./utils/barkodGoc')();
    console.log('[Seed] Tamamlandı.');
  } catch (e) {
    console.error('[Seed] Hata:', e.message);
  }
});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use('/public',  express.static(path.join(__dirname, 'public')));
// Statik sunum: uploads/_ozel (personel belgeleri) hiçbir yazımla (kodlanmış, büyük/küçük harf, ../ ile) statik verilmez; yalnız kimlik doğrulamalı rotalardan sunulur
app.use('/uploads', require('./utils/ozelEngel'), express.static(path.join(__dirname, 'uploads')));

app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(express.json({ limit: '20mb' }));
app.use(methodOverride('_method'));

// Session — memory store
app.use(session({
  secret: process.env.SESSION_SECRET || 'akekos_dev_secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 8 * 60 * 60 * 1000,
    httpOnly: true,
  },
}));

app.use(flash());

// Locals
app.use((req, res, next) => {
  res.locals.hata     = req.flash('hata');
  res.locals.basarili = req.flash('basarili');
  res.locals.user     = req.session.user || null;
  res.locals.appName  = t.app_name;
  res.locals.yil      = new Date().getFullYear();
  res.locals.t        = t;   // ← dil dosyası tüm view'larda erişilebilir
  next();
});

// Kimlik kartı karekodu: herkese açık doğrulama sayfası (oturum denetiminden ÖNCE)
app.use('/k', require('./routes/kimlikAcik'));

// Auth middleware
app.use((req, res, next) => {
  const open = ['/login', '/logout', '/public', '/uploads'];
  if (open.some(p => req.path.startsWith(p))) return next();
  if (req.session && req.session.user) return next();
  req.session.returnTo = req.originalUrl;
  return res.redirect('/login');
});

// Yetki (aşama 3B): her istekte req.yetki / res.locals.yetki
const Y = require('./utils/yetki');
app.use(Y.yukle);

// Sütun başlığı sıralaması (sunucu tarafı): görünümlerde <%- siraTh('alan', etiket) %>
const SR = require('./utils/siralama');
app.use((req, res, next) => { res.locals.siraTh = (alan, etiket, sinif) => SR.baslik(req, res.locals.siralama, alan, etiket, sinif); next(); });

// Routes
app.use('/',             require('./routes/auth'));
app.use('/',             require('./routes/dashboard'));
app.use('/organization', require('./routes/organization'));
app.use('/settings',     Y.tamGerek, require('./routes/settings'));
app.use('/personnel',    require('./routes/personnelEgitim')); // /:id/egitim (kişi eğitim kayıtları)
app.use('/personnel',    require('./routes/personnelKimlik')); // /:id/foto, /:id/kimlik (kimlik kartı)
app.use('/personnel',    require('./routes/personnelKkd'));    // /:id/kkd ve tutanak
app.use('/personnel',    require('./routes/personnelDocs'));   // /personnel/documents ve belge rotaları, /:id'den önce
app.use('/personnel',    require('./routes/personnel'));
app.use('/trainings',     require('./routes/trainings'));       // Eğitim Takibi
app.use('/accreditations', require('./routes/accreditations'));
app.use('/teams',        require('./routes/teams'));
app.use('/operations',   require('./routes/operations'));   // Operasyon Takibi + AFAD formları
app.use('/equipment',    require('./routes/equipment'));
app.use('/depot',        require('./routes/depot'));
app.use('/consumables',  require('./routes/supply').sarf);
app.use('/accessories',  require('./routes/supply').aksesuar);
app.use('/e',            require('./routes/scan'));
app.use('/data',         Y.tamGerek, require('./routes/data'));

// 404
app.use((req, res) => {
  res.status(404).send('<h1>404</h1><a href="/">Ana Sayfa</a>');
});

// Hata
app.use((err, req, res, next) => {
  console.error('[Hata]', err);
  res.status(500).send('<h1>Hata</h1><pre>' + err.message + '</pre>');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('[AKEKOS] http://localhost:' + PORT);
});

module.exports = app;
