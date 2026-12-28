'use strict';
/**
 * AKEKOS — Toplu veri aktarımı (içe / dışa aktarım)
 *
 * Desteklenen modüller: organization, categories, types, equipment
 * Desteklenen biçimler: Excel (.xlsx), CSV (; veya ,), JSON
 *
 * Her modülün sütun tanımı (FIELDS) tek kaynaktır: şablon, kılavuz sayfası,
 * dışa aktarım ve içe aktarım doğrulaması buradan üretilir.
 */
const ExcelJS      = require('exceljs');
const Organization = require('../models/Organization');
const BakimKaydi = require('../models/BakimKaydi');
const Konum = require('../models/Konum');
const KONUM = require('./konum');
const { bakimTarihleriniYenile } = require('./bakim');
const AnaKategori  = require('../models/AnaKategori');
const EkipmanTipi  = require('../models/EkipmanTipi');
const Demirbase    = require('../models/Demirbase');
const Sarf         = require('../models/Sarf');
const SarfHareketi = require('../models/SarfHareketi');
const Aksesuar     = require('../models/Aksesuar');
const Personel     = require('../models/Personel');
const PersonelBelge = require('../models/PersonelBelge');
const EgitimTuru   = require('../models/EgitimTuru');
const PersonelEgitim = require('../models/PersonelEgitim');
const BelgeTuru    = require('../models/BelgeTuru');
const KkdKalemi    = require('../models/KkdKalemi');
const KkdZimmet    = require('../models/KkdZimmet');
const Akreditasyon = require('../models/Akreditasyon');
const EkipUyelik   = require('../models/EkipUyelik');
const EkipMentor   = require('../models/EkipMentor');
const EkipGorevi   = require('../models/EkipGorevi');
const HizmetAlani  = require('../models/HizmetAlani');
const Ayar         = require('../models/Ayar');
const E            = require('./ekip');
const AKR          = require('./akreditasyon');
const Gizli        = require('./gizli');
const { generateBarcode, prefixOf } = require('./barcode');
const { applyKur } = require('./tcmb');

const t = require('../lang/tr');

// ─── Sabit listeler (etiketler dil dosyasından) ──────────────────────────────

const pairs = obj => Object.entries(obj);
const KADEME_OPTS = () => Organization.KADEME.map(k => [k, Organization.KADEME_ETIKET[k]]);
const KONUM_TIP_OPTS = () => Konum.TIPLER.map(k => [k, t['depot_type_' + k]]);
const BAKIM_TUR_OPTS = () => ['periyodik', 'kalibrasyon', 'onarim', 'kontrol'].map(k => [k, t['maint_type_' + k]]);
const BAKIM_SONUC_OPTS = () => ['uygun', 'uygun_degil', 'parca_degisti'].map(k => [k, t['maint_result_' + k]]);
const DURUM_OPTS  = () => ['aktif', 'bakimda', 'hurda', 'kayip', 'gorevde'].map(k => [k, t['equip_status_' + k]]);
const KONUM_OPTS  = () => pairs(t.data_konum_opts);
const PARA_OPTS   = () => pairs(t.data_para_opts);
const BOOL_OPTS   = () => pairs(t.data_bool_opts);
const SARF_KAT_OPTS  = () => Sarf.KATEGORILER.map(k => [k, t['sup_cat_' + k]]);
const SARF_BIRIM_OPTS = () => Sarf.OLCU_BIRIMLERI.map(k => [k, t['sup_unit_' + k]]);
const AKS_DURUM_OPTS = () => Aksesuar.DURUMLAR.map(k => [k, t['sup_status_' + k]]);
const EDINME_OPTS = () => Demirbase.EDINME_SEKLI.map(k => [k, t['equip_tkys_acq_' + k]]);
const PERS_TUR_OPTS = () => Personel.TURLER.map(k => [k, t['pers_type_' + k]]);
const PERS_SEKTOR_OPTS = () => Personel.SEKTORLER.map(k => [k, t['pers_sector_' + k]]);
const PERS_OGRENIM_OPTS = () => Personel.OGRENIM.map(k => [k, t['pers_edu_' + k]]);
const PERS_KAN_OPTS = () => Personel.KAN_GRUPLARI.map(k => [k, k]);
const BELGE_UYG_OPTS = () => PersonelBelge.UYGUNLUK.map(k => [k, t['pdoc_fit_' + k]]);
const AKR_HEDEF_OPTS = () => [['ekip', t.akr_target_ekip], ['kisi', t.akr_target_kisi]];
const AKR_DURUM_OPTS = () => Akreditasyon.DURUMLAR.map(k => [k, t['akr_status_' + k] || t['akr_state_' + k]]);
const EVET_HAYIR_OPTS = () => [['evet', t.yes], ['hayir', t.no]];
const IL_OPTS     = () => Object.keys(Organization.IL_KODLARI).map(i => [i, i]);
const OZELLIK_TIPLERI = ['text', 'number', 'boolean', 'select', 'date'];

// ─── Sütun tanımları ──────────────────────────────────────────────────────────
// Yapı burada, tüm metinler lang/tr.js → data_entities içinde.
// req: 'Y' zorunlu · 'C' koşullu · 'N' isteğe bağlı · 'X' yalnız dışa aktarım
// type: text | int | number | bool | date | enum

const STRUCTURE = {
  organization: { sheet: 'organizasyon', listUrl: '/organization', fields: [
    ['slug', 'C', 'text'], ['ad', 'Y', 'text'], ['kisaAd', 'N', 'text'], ['renk', 'N', 'text'], ['antetAdi', 'N', 'text'], ['birimTuru', 'C', 'text'], ['kademe', 'C', 'enum', KADEME_OPTS], ['ust', 'C', 'text'],
    ['merkezIl', 'C', 'enum', IL_OPTS], ['adres', 'N', 'text'], ['telefon', 'N', 'text'], ['email', 'N', 'text'],
    ['aciklama', 'N', 'text'], ['aktif', 'N', 'bool', BOOL_OPTS], ['olusturma', 'X', 'date'], ['guncelleme', 'X', 'date'],
  ] },
  categories: { sheet: 'anaKategoriler', listUrl: '/equipment/categories', fields: [
    ['kod', 'Y', 'text'], ['ad', 'C', 'text'], ['aciklama', 'N', 'text'], ['ikon', 'N', 'text'],
    ['sira', 'N', 'int'], ['aktif', 'N', 'bool', BOOL_OPTS], ['tipSayisi', 'X', 'int'],
  ] },
  types: { sheet: 'ekipmanTipleri', listUrl: '/equipment/types', fields: [
    ['slug', 'Y', 'text'], ['anaKategori', 'C', 'text'], ['altKategori', 'C', 'text'], ['tipNotu', 'N', 'text'],
    ['aciklama', 'N', 'text'], ['melAciklama', 'N', 'text'], ['bakimPeriyodu', 'N', 'int'],
    ['kalibrasyonGerekli', 'N', 'bool', BOOL_OPTS], ['ozellikSablonu', 'N', 'text'], ['aktif', 'N', 'bool', BOOL_OPTS],
    ['demirbasSayisi', 'X', 'int'],
  ] },
  equipment: { sheet: 'demirbaslar', listUrl: '/equipment', fields: [
    ['barkod', 'N', 'text'], ['ekipmanTipi', 'C', 'text'], ['birim', 'C', 'text'], ['marka', 'N', 'text'],
    ['model', 'N', 'text'], ['seriNo', 'N', 'text'], ['durum', 'N', 'enum', DURUM_OPTS], ['konum', 'N', 'text'],
    ['insaragList', 'N', 'bool', BOOL_OPTS], ['nfcId', 'N', 'text'], ['rfidEpc', 'N', 'text'],
    ['satinaAlimTarihi', 'N', 'date'], ['garantiBitis', 'N', 'date'], ['sonBakimTarihi', 'N', 'date'],
    ['fiyatTutar', 'N', 'number'], ['fiyatBirim', 'N', 'enum', PARA_OPTS], ['faturaNo', 'N', 'text'], ['faturaTarih', 'N', 'date'],
    ['edinmeSekli', 'N', 'enum', EDINME_OPTS],
    ['tifNo', 'N', 'text'], ['tifTarih', 'N', 'date'], ['sicilNo', 'N', 'text'], ['teslimAlan', 'N', 'text'],
    ['zimmetBelgeNo', 'N', 'text'], ['zimmetTarih', 'N', 'date'],
    ['ozellikler', 'N', 'text'], ['notlar', 'N', 'text'], ['tkysDurum', 'X', 'text'],
    ['fiyatTL', 'X', 'number'], ['fiyatEUR', 'X', 'number'], ['fiyatUSD', 'X', 'number'], ['tcmbKurTarih', 'X', 'date'],
    ['anaKategoriAdi', 'X', 'text'], ['tipAdi', 'X', 'text'], ['birimAdi', 'X', 'text'],
    ['sonraBakimTarihi', 'X', 'date'], ['olusturma', 'X', 'date'], ['guncelleme', 'X', 'date'],
  ] },
};

STRUCTURE.locations = { sheet: 'konumlar', listUrl: '/depot', fields: [
  ['barkod', 'N', 'text'], ['ad', 'C', 'text'], ['tip', 'C', 'enum', KONUM_TIP_OPTS], ['birim', 'C', 'text'], ['ust', 'C', 'text'],
  ['tasinabilir', 'N', 'bool', BOOL_OPTS], ['plaka', 'N', 'text'], ['marka', 'N', 'text'], ['model', 'N', 'text'], ['adres', 'N', 'text'], ['sorumlu', 'N', 'text'], ['aciklama', 'N', 'text'],
  ['nfcId', 'N', 'text'], ['rfidEpc', 'N', 'text'], ['aktif', 'N', 'bool', BOOL_OPTS],
  ['yol', 'X', 'text'], ['ekipmanSayisi', 'X', 'int'],
] };
STRUCTURE.maintenance = { sheet: 'bakimKayitlari', listUrl: '/equipment', fields: [
  ['barkod', 'Y', 'text'], ['tur', 'Y', 'enum', BAKIM_TUR_OPTS], ['acilisTarihi', 'Y', 'date'], ['kapanisTarihi', 'Y', 'date'],
  ['yapan', 'N', 'text'], ['sonuc', 'N', 'enum', BAKIM_SONUC_OPTS], ['garantiKapsaminda', 'N', 'bool', BOOL_OPTS], ['not', 'N', 'text'],
  ['tipAdi', 'X', 'text'], ['marka', 'X', 'text'], ['model', 'X', 'text'], ['belge', 'X', 'text'], ['olusturma', 'X', 'date'],
] };

STRUCTURE.consumables = { sheet: 'sarflar', listUrl: '/consumables', fields: [
  ['barkod', 'N', 'text'], ['ad', 'C', 'text'], ['kategori', 'C', 'enum', SARF_KAT_OPTS], ['olcuBirimi', 'N', 'enum', SARF_BIRIM_OPTS],
  ['birim', 'C', 'text'], ['konum', 'N', 'text'], ['miktar', 'N', 'number'], ['uyariEsigi', 'N', 'number'],
  ['skt', 'N', 'date'], ['tett', 'N', 'date'], ['marka', 'N', 'text'], ['tipler', 'N', 'text'], ['ekipmanlar', 'N', 'text'],
  ['aciklama', 'N', 'text'], ['nfcId', 'N', 'text'], ['rfidEpc', 'N', 'text'], ['aktif', 'N', 'bool', BOOL_OPTS], ['yol', 'X', 'text'],
] };
STRUCTURE.accessories = { sheet: 'aksesuarlar', listUrl: '/accessories', fields: [
  ['barkod', 'N', 'text'], ['ad', 'C', 'text'], ['marka', 'N', 'text'], ['model', 'N', 'text'], ['seriNo', 'N', 'text'],
  ['durum', 'N', 'enum', AKS_DURUM_OPTS], ['birim', 'C', 'text'], ['konum', 'N', 'text'], ['tipler', 'N', 'text'], ['ekipmanlar', 'N', 'text'],
  ['aciklama', 'N', 'text'], ['nfcId', 'N', 'text'], ['rfidEpc', 'N', 'text'], ['aktif', 'N', 'bool', BOOL_OPTS], ['yol', 'X', 'text'],
] };

STRUCTURE.personnel = { sheet: 'personel', listUrl: '/personnel', fields: [
  ['tc', 'C', 'text'], ['ad', 'C', 'text'], ['soyad', 'C', 'text'], ['dogumTarihi', 'N', 'date'],
  ['tur', 'N', 'enum', PERS_TUR_OPTS], ['sektor', 'N', 'enum', PERS_SEKTOR_OPTS], ['calistigiYer', 'N', 'text'], ['yedek', 'N', 'bool', BOOL_OPTS],
  ['birim', 'C', 'text'], ['unvan', 'N', 'text'], ['ogrenim', 'N', 'enum', PERS_OGRENIM_OPTS], ['kanGrubu', 'N', 'enum', PERS_KAN_OPTS],
  ['telsizCagriKodu', 'N', 'text'], ['telefon', 'N', 'text'], ['eposta', 'N', 'text'], ['adres', 'N', 'text'],
  ['acilAd', 'N', 'text'], ['acilYakinlik', 'N', 'text'], ['acilTelefon', 'N', 'text'],
  ['pasaportTur', 'N', 'text'], ['pasaportNo', 'N', 'text'], ['pasaportGecerlilik', 'N', 'date'],
  ['ilDegisikligi', 'N', 'enum', EVET_HAYIR_OPTS], ['ehliyetler', 'N', 'text'],
  ['kullaniciAdi', 'N', 'text'], ['notlar', 'N', 'text'],
  ['aktif', 'N', 'bool', BOOL_OPTS], ['tcMaske', 'X', 'text'], ['olusturma', 'X', 'date'],
] };

STRUCTURE.personnel_docs = { sheet: 'personel_belgeleri', listUrl: '/personnel/documents', fields: [
  ['tc', 'C', 'text'], ['ad', 'C', 'text'], ['soyad', 'C', 'text'], ['dogumTarihi', 'N', 'date'],
  ['belgeTuru', 'Y', 'text'], ['baslik', 'N', 'text'], ['belgeNo', 'N', 'text'], ['verilisTarihi', 'N', 'date'], ['gecerlilik', 'N', 'date'],
  ['uygunluk', 'N', 'enum', BELGE_UYG_OPTS], ['not', 'N', 'text'], ['aktif', 'N', 'bool', BOOL_OPTS],
  ['dosya', 'X', 'text'], ['birim', 'X', 'text'],
] };

STRUCTURE.personnel_training = { sheet: 'personel_egitimleri', listUrl: '/trainings', fields: [
  ['tc', 'C', 'text'], ['ad', 'C', 'text'], ['soyad', 'C', 'text'], ['dogumTarihi', 'N', 'date'],
  ['egitimTuru', 'Y', 'text'], ['tarih', 'Y', 'date'], ['gecerlilik', 'N', 'date'], ['veren', 'N', 'text'], ['saat', 'N', 'text'], ['belgeNo', 'N', 'text'],
  ['not', 'N', 'text'], ['aktif', 'N', 'bool', BOOL_OPTS], ['dosya', 'X', 'text'], ['birim', 'X', 'text'],
] };

STRUCTURE.personnel_kkd = { sheet: 'personel_kkd', listUrl: '/personnel', fields: [
  ['tc', 'C', 'text'], ['ad', 'C', 'text'], ['soyad', 'C', 'text'], ['dogumTarihi', 'N', 'date'],
  ['kalem', 'Y', 'text'], ['beden', 'C', 'text'], ['marka', 'N', 'text'], ['model', 'N', 'text'], ['renk', 'N', 'text'], ['adet', 'N', 'int'], ['teslimTarihi', 'N', 'date'], ['iadeTarihi', 'N', 'date'],
  ['not', 'N', 'text'], ['aktif', 'N', 'bool', BOOL_OPTS], ['birim', 'X', 'text'],
] };

STRUCTURE.accreditations = { sheet: 'akreditasyonlar', listUrl: '/accreditations', fields: [
  ['hedef', 'Y', 'enum', AKR_HEDEF_OPTS], ['birim', 'C', 'text'],
  ['tc', 'C', 'text'], ['ad', 'C', 'text'], ['soyad', 'C', 'text'], ['dogumTarihi', 'N', 'date'],
  ['hizmetAlani', 'Y', 'text'], ['duzey', 'N', 'text'], ['belgeNo', 'N', 'text'], ['baslangic', 'Y', 'date'], ['bitis', 'C', 'date'],
  ['durum', 'N', 'enum', AKR_DURUM_OPTS], ['not', 'N', 'text'], ['aktif', 'N', 'bool', BOOL_OPTS],
  ['gorunen', 'X', 'text'], ['ekipAdi', 'X', 'text'],
] };

STRUCTURE.team_members = { sheet: 'ekip_uyeleri', listUrl: '/teams', fields: [
  ['birim', 'Y', 'text'], ['tc', 'C', 'text'], ['ad', 'C', 'text'], ['soyad', 'C', 'text'], ['dogumTarihi', 'N', 'date'],
  ['gorevler', 'N', 'text'], ['giris', 'C', 'date'], ['aktif', 'N', 'bool', BOOL_OPTS], ['ekipAdi', 'X', 'text'],
] };

STRUCTURE.team_mentors = { sheet: 'ekip_mentorleri', listUrl: '/teams', fields: [
  ['birim', 'Y', 'text'], ['tc', 'C', 'text'], ['ad', 'C', 'text'], ['soyad', 'C', 'text'], ['dogumTarihi', 'N', 'date'],
  ['baslangic', 'C', 'date'], ['aktif', 'N', 'bool', BOOL_OPTS], ['ekipAdi', 'X', 'text'],
] };

const ENTITIES = {};
for (const [id, st] of Object.entries(STRUCTURE)) {
  const txt = t.data_entities[id];
  ENTITIES[id] = {
    sheet: st.sheet, listUrl: st.listUrl, title: txt.title, keyNote: txt.keyNote, orderNote: txt.orderNote,
    fields: st.fields.map(([key, req, type, options]) => {
      const [label, format, desc, example] = txt.fields[key] || [key, '', '', ''];
      return { key, req, type, options, label, format, desc, example };
    }),
  };
}

const ORDER = ['organization', 'categories', 'types', 'locations', 'equipment', 'maintenance', 'consumables', 'accessories', 'personnel', 'personnel_docs', 'personnel_training', 'personnel_kkd', 'accreditations', 'team_members', 'team_mentors'];
const REQ_LABEL = t.data_req_label;

function optionsOf(f) {
  return typeof f.options === 'function' ? f.options() : (f.options || []);
}
function importFields(id) { return ENTITIES[id].fields.filter(f => f.req !== 'X'); }

// ─── Değer dönüştürücüler ─────────────────────────────────────────────────────

const CLEAR = Symbol('clear');

function trLower(s) { return String(s).toLocaleLowerCase('tr-TR').trim(); }

function cellToPlain(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if (v.result !== undefined) return cellToPlain(v.result);
    if (Array.isArray(v.richText)) return v.richText.map(r => r.text).join('');
    if (v.text !== undefined) return cellToPlain(v.text);
    if (v.error) return '';
    return String(v);
  }
  return v;
}

function parseBool(v) {
  const s = trLower(v);
  if (['evet', 'e', 'true', 'doğru', 'dogru', '1', 'aktif', 'yes', 'y', 'x', '✓'].includes(s)) return true;
  if (['hayır', 'hayir', 'h', 'false', 'yanlış', 'yanlis', '0', 'pasif', 'no', 'n'].includes(s)) return false;
  throw new Error(t.data_err.bool(v));
}

function parseNumber(v) {
  if (typeof v === 'number') return v;
  let s = String(v).replace(/\s/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  const n = Number(s);
  if (!isFinite(n)) throw new Error(t.data_err.number(v));
  return n;
}

function parseDate(v) {
  if (v instanceof Date) return v;
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)); // Excel seri tarihi
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  throw new Error(t.data_err.date(v));
}

function parseValue(f, raw) {
  const v = cellToPlain(raw);
  if (v === '' || (typeof v === 'string' && v.trim() === '')) return undefined;
  if (typeof v === 'string' && v.trim() === '-') return CLEAR;
  switch (f.type) {
    case 'bool':   return parseBool(v);
    case 'int': {
      const n = parseNumber(v);
      if (!Number.isInteger(n)) throw new Error(t.data_err.int(v));
      return n;
    }
    case 'number': return parseNumber(v);
    case 'date':   return parseDate(v);
    case 'enum': {
      const s = trLower(v);
      const hit = optionsOf(f).find(([val, lab]) => trLower(val) === s || trLower(lab) === s);
      if (!hit) throw new Error(t.data_err.enum(v, optionsOf(f).map(o => o[0]).slice(0, 12).join(', ') + (optionsOf(f).length > 12 ? '…' : '')));
      return hit[0];
    }
    default:
      return v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim();
  }
}

// ─── Dosya okuma ──────────────────────────────────────────────────────────────

function detectEntityBySheet(name) {
  const n = trLower(name).replace(/[^a-zçğıöşü]/g, '');
  for (const id of ORDER) {
    const e = ENTITIES[id];
    const aliases = [id, e.sheet, e.title].map(x => trLower(x).replace(/[^a-zçğıöşü]/g, ''));
    if (aliases.includes(n)) return id;
  }
  return null;
}

// Modül sayfasından yüklenen dosyada, o modülün dayandığı (ORDER'da önce gelen)
// sayfalar da varsa birlikte işlenir; sonra gelen modüllerin sayfaları atlanır.
function wanted(forcedId, id) {
  if (!forcedId || forcedId === 'all') return true;
  return ORDER.indexOf(id) <= ORDER.indexOf(forcedId);
}

function normalizeHeader(h) { return String(cellToPlain(h)).trim(); }

function mapHeaders(id, headers) {
  const fields = ENTITIES[id].fields;
  const map = {};      // sütun indeksi → alan anahtarı
  const unknown = [];
  headers.forEach((h, i) => {
    if (!h) return;
    const s = trLower(h);
    const f = fields.find(x => trLower(x.key) === s || trLower(x.label) === s);
    if (f) { if (f.req !== 'X') map[i] = f.key; }
    else if (!h.startsWith('_')) unknown.push(h);
  });
  return { map, unknown };
}

function rowsFromMatrix(id, matrix) {
  const headers = (matrix[0] || []).map(normalizeHeader);
  const { map, unknown } = mapHeaders(id, headers);
  const rows = [];
  for (let r = 1; r < matrix.length; r++) {
    const line = matrix[r] || [];
    if (!line.some(c => String(cellToPlain(c)).trim() !== '')) continue;
    const obj = { _satir: r + 1 };
    for (const [i, key] of Object.entries(map)) obj[key] = line[i];
    rows.push(obj);
  }
  return { rows, unknown, headerCount: Object.keys(map).length };
}

async function readXlsx(buffer, forcedId) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const out = {};
  wb.eachSheet(ws => {
    let id = detectEntityBySheet(ws.name);
    const skip = [t.data_xlsx_general_sheet, t.data_xlsx_lists_sheet].includes(ws.name) || ws.name.startsWith(t.data_xlsx_guide_prefix);
    if (!id && !skip && forcedId && forcedId !== 'all' && Object.keys(out).length === 0) id = forcedId;
    if (!id || !wanted(forcedId, id)) return;
    const matrix = [];
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      const vals = row.values.slice(1); // exceljs 1 tabanlı
      matrix[n - 1] = vals;
    });
    out[id] = rowsFromMatrix(id, matrix);
  });
  return out;
}

function parseCsvText(text) {
  text = text.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/)[0] || '';
  const delim = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = []; let cur = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

function readCsv(buffer, forcedId, filename) {
  let id = forcedId && forcedId !== 'all' ? forcedId : detectEntityBySheet((filename || '').replace(/\.[^.]+$/, ''));
  if (!id) throw new Error(t.data_err.csv_module);
  return { [id]: rowsFromMatrix(id, parseCsvText(buffer.toString('utf8'))) };
}

function readJson(buffer, forcedId) {
  const data = JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/, ''));
  const out = {};
  const take = (id, arr) => {
    if (!Array.isArray(arr)) return;
    const keys = [...new Set(arr.flatMap(o => Object.keys(o || {})))];
    const matrix = [keys, ...arr.map(o => keys.map(k => (o || {})[k] ?? ''))];
    out[id] = rowsFromMatrix(id, matrix);
  };
  if (Array.isArray(data)) {
    if (!forcedId || forcedId === 'all') throw new Error(t.data_err.json_array);
    take(forcedId, data);
  } else {
    for (const [k, v] of Object.entries(data)) {
      const id = detectEntityBySheet(k);
      if (id && wanted(forcedId, id)) take(id, v);
    }
  }
  return out;
}

async function readFile(buffer, filename, forcedId) {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  let out;
  if (ext === 'xlsx' || ext === 'xlsm') out = await readXlsx(buffer, forcedId);
  else if (ext === 'csv' || ext === 'txt') out = readCsv(buffer, forcedId, filename);
  else if (ext === 'json') out = readJson(buffer, forcedId);
  else throw new Error(t.data_err.file_type);
  if (!Object.keys(out).length) throw new Error(t.data_err.no_sheet);
  return out;
}

// ─── Doğrulama ve yazma ───────────────────────────────────────────────────────

function parseRow(id, raw) {
  const vals = {}; const errors = [];
  for (const f of importFields(id)) {
    if (!(f.key in raw)) continue;
    try {
      const v = parseValue(f, raw[f.key]);
      if (v !== undefined) vals[f.key] = v;
    } catch (e) { errors.push(`${f.key}: ${e.message}`); }
  }
  return { vals, errors };
}

const has = (vals, k) => vals[k] !== undefined && vals[k] !== CLEAR;
const val = (vals, k, empty = '') => (vals[k] === CLEAR ? empty : vals[k]);
function setIf(doc, vals, k, path = k, empty = '') {
  if (vals[k] === undefined) return;
  doc.set(path, val(vals, k, empty));
}
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nameRe = s => new RegExp('^' + escRe(String(s).trim()) + '$', 'i');

function parseSablon(text) {
  return String(text).split(';').map(s => s.trim()).filter(Boolean).map(part => {
    let p = part; let zorunlu = false;
    if (p.endsWith('*')) { zorunlu = true; p = p.slice(0, -1).trim(); }
    let tip = 'text'; let secenekler = [];
    const mt = p.match(/\(([^)]*)\)\s*$/);
    if (mt) {
      p = p.slice(0, mt.index).trim();
      const tt = mt[1].trim();
      if (/^select\s*:/i.test(tt)) { tip = 'select'; secenekler = tt.replace(/^select\s*:/i, '').split('|').map(x => x.trim()).filter(Boolean); }
      else if (OZELLIK_TIPLERI.includes(tt.toLowerCase())) tip = tt.toLowerCase();
      else throw new Error(t.data_err.sablon_type(tt));
    }
    let birim = '';
    const mb = p.match(/\[([^\]]*)\]\s*$/);
    if (mb) { birim = mb[1].trim(); p = p.slice(0, mb.index).trim(); }
    if (!p) throw new Error(t.data_err.sablon_empty(part));
    return { ad: p, birim, tip, secenekler, zorunlu };
  });
}
function formatSablon(list) {
  return (list || []).map(o => {
    let s = o.ad;
    if (o.birim) s += ` [${o.birim}]`;
    if (o.tip === 'select') s += ` (select:${(o.secenekler || []).join('|')})`;
    else if (o.tip && o.tip !== 'text') s += ` (${o.tip})`;
    if (o.zorunlu) s += '*';
    return s;
  }).join('; ');
}
function parseOzellikler(text, sablon) {
  return String(text).split(';').map(s => s.trim()).filter(Boolean).map(part => {
    const i = part.indexOf('=');
    if (i < 1) throw new Error(t.data_err.ozellik_format(part));
    const ad = part.slice(0, i).trim();
    let deger = part.slice(i + 1).trim();
    let birim = '';
    const s = (sablon || []).find(x => trLower(x.ad) === trLower(ad));
    if (s && s.birim && deger.endsWith(' ' + s.birim)) { birim = s.birim; deger = deger.slice(0, -(s.birim.length + 1)).trim(); }
    if (s && s.tip === 'number') { try { deger = parseNumber(deger); } catch (_) { /* metin olarak kalır */ } }
    return { ad, deger, birim };
  });
}
function formatOzellikler(list) {
  return (list || []).map(o => `${o.ad}=${o.deger ?? ''}${o.birim ? ' ' + o.birim : ''}`).join('; ');
}

// Organizasyon
async function findOrgRef(ref, ctx, kademeler) {
  const s = String(ref).trim();
  const filter = /^\d{6}$/.test(s) ? { slug: s } : { ad: nameRe(s) };
  if (kademeler) filter.kademe = { $in: kademeler };
  const list = await Organization.find(filter).limit(3);
  if (list.length > 1) throw new Error(t.data_err.org_multi(s));
  if (list.length) return list[0];
  const p = ctx.pendingOrg.find(o => (o.slug === s || trLower(o.ad) === trLower(s)) && (!kademeler || kademeler.includes(o.kademe)));
  if (p) return p;
  return null;
}

async function cascadeDeactivate(parentId) {
  const children = await Organization.find({ ust: parentId, aktif: true });
  for (const c of children) { c.aktif = false; await c.save(); await cascadeDeactivate(c._id); }
}

const LEGACY_TUR = { bakanlik: 'bakanlik', tasra: 'il_mudurlukleri', il_bolge: 'il', ake: 'ake', alt_birim: 'alt_birim' };

async function processOrganization(vals, ctx, commit) {
  const BirimTuru = require('../models/BirimTuru');
  let doc = null;
  if (has(vals, 'slug')) {
    doc = await Organization.findOne({ slug: vals.slug });
    if (!doc) throw new Error(t.data_err.org_slug_none(vals.slug));
  }

  // Birim türü: kod ya da ad; verilmediyse eski dosyalar için kademeden varsayılan tür
  let tur = null;
  if (has(vals, 'birimTuru')) {
    const v = String(vals.birimTuru).trim();
    tur = await BirimTuru.findOne({ kod: v }) || await BirimTuru.findOne({ ad: nameRe(v) });
    if (!tur) throw new Error(t.data_err.org_type_none(vals.birimTuru));
  } else if (doc && doc.birimTuru) {
    tur = await BirimTuru.findById(doc.birimTuru);
  } else if (vals.kademe || (doc && doc.kademe)) {
    tur = await BirimTuru.findOne({ kod: LEGACY_TUR[vals.kademe || doc.kademe] });
  }
  if (!tur) throw new Error(t.data_err.required('birimTuru'));
  if (doc && doc.birimTuru && String(doc.birimTuru) !== String(tur._id) && ['ake', 'alt_birim'].includes(doc.kademe)) throw new Error(t.data_err.org_kademe_lock);

  let parent = null;
  if (has(vals, 'ust')) {
    if (tur.rol === 'bakanlik') throw new Error(t.data_err.org_root_parent);
    parent = await findOrgRef(vals.ust, ctx, null);
    if (!parent) throw new Error(t.data_err.org_parent_none(vals.ust, tur.ust && tur.ust.length ? '' : ''));
  } else if (doc && doc.ust) {
    parent = await Organization.findById(doc.ust);
  }
  // Üst birimin türü bu türün izin verdiği üst türlerden olmalı
  if (parent && !parent._pending && tur.ust && tur.ust.length && !tur.ust.some(id => String(id) === String(parent.birimTuru))) {
    throw new Error(t.data_err.org_type_parent(tur.ad, parent.ad));
  }

  const kademe = tur.rol === 'bakanlik' ? 'bakanlik' : tur.rol === 'ake' ? 'ake' : tur.rol === 'alt_birim' ? 'alt_birim'
    : (parent && parent.kademe === 'bakanlik' ? 'tasra' : 'il_bolge');

  if (!doc) {
    if (!has(vals, 'ad')) throw new Error(t.data_err.required('ad'));
    const q = { kademe, ad: nameRe(vals.ad) };
    if (kademe !== 'bakanlik') q.ust = parent && parent._id && !parent._pending ? parent._id : undefined;
    if (kademe === 'bakanlik' || (parent && !parent._pending)) doc = await Organization.findOne(q);
  }

  const action = doc ? 'update' : 'create';
  if (action === 'create') {
    if (kademe !== 'bakanlik' && !parent) throw new Error(t.data_err.required('ust'));
    if (['il_bolge', 'ake', 'alt_birim'].includes(kademe) && !has(vals, 'merkezIl')) throw new Error(t.data_err.required('merkezIl'));
  }
  const label = has(vals, 'ad') ? vals.ad : doc.ad;

  if (!commit) {
    if (action === 'create') ctx.pendingOrg.push({ _pending: true, _id: null, ad: vals.ad, kademe, birimTuru: tur._id, slug: null });
    return { action, label };
  }
  if (!doc) doc = new Organization({ kademe });
  if (vals.ad !== undefined && vals.ad !== CLEAR) doc.ad = vals.ad;
  if (parent) doc.ust = parent._id;
  doc.birimTuru = tur._id;
  if (vals.renk !== undefined) vals.renk = vals.renk === CLEAR ? CLEAR : require('./renk').temizle(String(vals.renk));
  for (const k of ['kisaAd', 'renk', 'antetAdi', 'merkezIl', 'adres', 'telefon', 'email', 'aciklama']) setIf(doc, vals, k, k, undefined);
  const deactivate = vals.aktif === false && doc.aktif !== false;
  if (typeof vals.aktif === 'boolean') doc.aktif = vals.aktif;
  await doc.save();
  if (deactivate && doc._id) await cascadeDeactivate(doc._id);
  return { action, label: doc.ad + (doc.slug ? ` (${doc.slug})` : '') };
}

// Ana kategori
async function processCategory(vals, ctx, commit) {
  if (!has(vals, 'kod')) throw new Error(t.data_err.required('kod'));
  let doc = await AnaKategori.findOne({ kod: vals.kod });
  const action = doc ? 'update' : 'create';
  if (!doc && !has(vals, 'ad')) throw new Error(t.data_err.required_new('ad'));
  if (!commit) { if (!doc) ctx.pendingCat.push(vals.kod); return { action, label: vals.kod }; }
  if (!doc) doc = new AnaKategori({ kod: vals.kod });
  setIf(doc, vals, 'ad'); setIf(doc, vals, 'aciklama'); setIf(doc, vals, 'ikon', 'ikon', 'fa-box');
  setIf(doc, vals, 'sira', 'sira', 0);
  if (typeof vals.aktif === 'boolean') doc.aktif = vals.aktif;
  await doc.save();
  return { action, label: `${doc.ad} (${doc.kod})` };
}

// Ekipman tipi
async function processType(vals, ctx, commit) {
  if (!has(vals, 'slug')) throw new Error(t.data_err.required('slug'));
  const dups = await EkipmanTipi.find({ slug: vals.slug }).limit(2);
  if (dups.length > 1) throw new Error(t.data_err.type_multi(vals.slug));
  let doc = dups[0] || null;
  const action = doc ? 'update' : 'create';

  let katId;
  if (has(vals, 'anaKategori')) {
    const k = await AnaKategori.findOne({ $or: [{ kod: vals.anaKategori }, { ad: nameRe(vals.anaKategori) }] });
    if (k) katId = k._id;
    else if (!commit && ctx.pendingCat.includes(vals.anaKategori)) katId = 'pending';
    else throw new Error(t.data_err.cat_none(vals.anaKategori));
  }
  if (!doc) {
    if (!katId) throw new Error(t.data_err.required_new('anaKategori'));
    if (!has(vals, 'altKategori')) throw new Error(t.data_err.required_new('altKategori'));
  }
  let sablon;
  if (vals.ozellikSablonu !== undefined) sablon = vals.ozellikSablonu === CLEAR ? [] : parseSablon(vals.ozellikSablonu);

  if (!commit) { if (!doc) ctx.pendingType.push(vals.slug); return { action, label: vals.slug }; }
  if (!doc) doc = new EkipmanTipi({ slug: vals.slug });
  if (katId) doc.anaKategori = katId;
  setIf(doc, vals, 'altKategori'); setIf(doc, vals, 'tipNotu'); setIf(doc, vals, 'aciklama');
  setIf(doc, vals, 'melAciklama');
  if (!doc.melAciklama) doc.melAciklama = doc.altKategori;
  setIf(doc, vals, 'bakimPeriyodu', 'bakimPeriyodu', 365);
  if (typeof vals.kalibrasyonGerekli === 'boolean') doc.kalibrasyonGerekli = vals.kalibrasyonGerekli;
  if (sablon) doc.ozellikSablonu = sablon;
  if (typeof vals.aktif === 'boolean') doc.aktif = vals.aktif;
  await doc.save();
  return { action, label: `${doc.altKategori} (${doc.slug})` };
}

// Konum başvurusu: barkod ya da tam ad. Önizlemede aynı dosyada yeni eklenecek konumlar kabul edilir.
async function findKonumRef(ref, ctx) {
  const s = String(ref).trim();
  const b = await Konum.findOne({ barkod: s });
  if (b) return b;
  const list = await Konum.find({ ad: nameRe(s) }).limit(3);
  if (list.length > 1) throw new Error(t.data_err.konum_multi(s));
  if (list.length) return list[0];
  if (ctx.pendingKonum.some(x => trLower(x) === trLower(s))) return { _pending: true, ad: s };
  return null;
}

// Depo / iç birim. Eşleştirme: barkod; yoksa depo için ad + bağlı birim, iç birim için ad + üst konum.
async function processLocation(vals, ctx, commit) {
  let doc = null, org = null, ust = null;
  if (has(vals, 'birim')) {
    org = await findOrgRef(vals.birim, ctx, ['ake', 'alt_birim']);
    if (!org) throw new Error(t.data_err.unit_none(vals.birim));
    if (org._pending && commit) throw new Error(t.data_err.unit_pending(vals.birim));
  }
  if (has(vals, 'ust')) {
    ust = await findKonumRef(vals.ust, ctx);
    if (!ust) throw new Error(t.data_err.konum_none(vals.ust));
  }
  if (has(vals, 'barkod')) doc = await Konum.findOne({ barkod: vals.barkod });
  if (!doc && has(vals, 'ad')) {
    if (has(vals, 'ust') && ust && !ust._pending) doc = await Konum.findOne({ ad: nameRe(vals.ad), ust: ust._id });
    else if (org && !org._pending && (!has(vals, 'tip') || vals.tip === 'depo')) doc = await Konum.findOne({ ad: nameRe(vals.ad), tip: 'depo', orgId: org._id });
  }
  const action = doc ? 'update' : 'create';
  const tip = has(vals, 'tip') ? vals.tip : (doc ? doc.tip : undefined);
  if (!doc) {
    if (!has(vals, 'ad')) throw new Error(t.data_err.required_new('ad'));
    if (!tip) throw new Error(t.data_err.required_new('tip'));
    if (tip === 'depo' && !org) throw new Error(t.data_err.konum_org);
    if (tip !== 'depo' && !ust) throw new Error(t.data_err.konum_parent);
  } else if (has(vals, 'tip') && (vals.tip === 'depo') !== (doc.tip === 'depo')) {
    throw new Error(t.data_err.konum_tip_lock);
  }
  if (doc && ust && !ust._pending) {
    const alt = await KONUM.altAgacIdleri(doc._id);
    if (alt.includes(String(ust._id))) throw new Error(t.data_err.konum_cycle);
    if (String(doc.ust || '') !== String(ust._id) && !doc.tasinabilir) throw new Error(t.depot_flash_not_movable);
  }
  const ad = has(vals, 'ad') ? vals.ad : (doc && doc.ad);
  if (doc && vals.aktif === false && doc.aktif !== false) {
    const idler = await KONUM.altAgacIdleri(doc._id);
    const [e, c] = await Promise.all([Demirbase.countDocuments({ konumId: { $in: idler } }), Konum.countDocuments({ _id: { $in: idler.filter(x => x !== String(doc._id)) }, aktif: { $ne: false } })]);
    if (e || c) throw new Error(t.data_err.konum_has_content(e, c));
  }
  if (!commit) { if (!doc) ctx.pendingKonum.push(ad); return { action, label: `${ad} (${t['depot_type_' + tip] || tip})` }; }

  if (!doc) {
    let rootOrg = org;
    if (tip !== 'depo') { const kok = await Konum.findById(ust.depo).populate('orgId', 'slug'); rootOrg = kok && kok.orgId; }
    doc = new Konum({ ad, tip, barkod: has(vals, 'barkod') ? vals.barkod : await KONUM.benzersizBarkod(rootOrg ? rootOrg.slug : '') });
    if (tip === 'depo') { doc.orgId = org._id; doc.depo = doc._id; }
    else { doc.ust = ust._id; doc.depo = ust.depo; }
    if (vals.tasinabilir === undefined) doc.tasinabilir = Konum.TASINABILIR_VARSAYILAN.includes(tip);
  } else {
    if (has(vals, 'ad')) doc.ad = vals.ad;
    if (has(vals, 'tip') && tip !== 'depo') doc.tip = tip;
    if (org && doc.tip === 'depo') doc.orgId = org._id;
    if (ust && String(doc.ust || '') !== String(ust._id)) {
      const kaynak = doc.ust, kaynakYol = await KONUM.yolOf(kaynak);
      const alt = await KONUM.altAgacIdleri(doc._id);
      doc.ust = ust._id;
      if (String(doc.depo) !== String(ust.depo)) { doc.depo = ust.depo; await Konum.updateMany({ _id: { $in: alt.filter(x => x !== String(doc._id)) } }, { $set: { depo: ust.depo } }); }
      await doc.save();
      await KONUM.hareketKaydet({ tur: 'konum', konum: doc._id, kaynak, hedef: ust._id, kaynakYol });
    }
  }
  if (typeof vals.tasinabilir === 'boolean') doc.tasinabilir = vals.tasinabilir;
  for (const k of ['adres', 'sorumlu', 'aciklama', 'nfcId', 'rfidEpc', 'plaka', 'marka', 'model']) setIf(doc, vals, k);
  if (typeof vals.aktif === 'boolean') doc.aktif = vals.aktif;
  await doc.save();
  return { action, label: `${doc.ad} (${t['depot_type_' + doc.tip] || doc.tip}) · ${doc.barkod}` };
}

// Demirbaş
async function processEquipment(vals, ctx, commit) {
  let doc = null;
  if (has(vals, 'barkod')) doc = await Demirbase.findOne({ barkod: vals.barkod });
  if (!doc && has(vals, 'marka') && has(vals, 'model') && has(vals, 'seriNo')) {
    const list = await Demirbase.find({ marka: nameRe(vals.marka), model: nameRe(vals.model), seriNo: vals.seriNo }).limit(2);
    if (list.length > 1) throw new Error(t.data_err.equip_multi);
    doc = list[0] || null;
  }
  const action = doc ? 'update' : 'create';

  let tip = null;
  if (has(vals, 'ekipmanTipi')) {
    tip = await EkipmanTipi.findOne({ slug: vals.ekipmanTipi });
    if (!tip && !(!commit && ctx.pendingType.includes(vals.ekipmanTipi))) throw new Error(t.data_err.type_none(vals.ekipmanTipi));
  }
  let org = null;
  if (has(vals, 'birim')) {
    org = await findOrgRef(vals.birim, ctx, ['ake', 'alt_birim']);
    if (!org) throw new Error(t.data_err.unit_none(vals.birim));
    if (org._pending && commit) throw new Error(t.data_err.unit_pending(vals.birim));
  }
  let konumRef = null;
  if (has(vals, 'konum')) {
    konumRef = await findKonumRef(vals.konum, ctx);
    if (!konumRef) throw new Error(t.data_err.konum_none(vals.konum));
    if (konumRef._pending && commit) throw new Error(t.data_err.konum_none(vals.konum));
    if (konumRef.aktif === false) throw new Error(t.depot_flash_target_bad);
  }
  if (!doc) {
    if (!has(vals, 'ekipmanTipi')) throw new Error(t.data_err.required_new('ekipmanTipi'));
    if (!has(vals, 'birim')) throw new Error(t.data_err.required_new('birim'));
  }
  if (has(vals, 'barkod') && !doc && ctx.barkodlar.has(vals.barkod)) throw new Error(t.data_err.barcode_dup(vals.barkod));
  const sablon = tip ? tip.ozellikSablonu : (doc ? (await EkipmanTipi.findById(doc.ekipmanTipi).lean() || {}).ozellikSablonu : []);
  let ozellikler;
  if (vals.ozellikler !== undefined) ozellikler = vals.ozellikler === CLEAR ? [] : parseOzellikler(vals.ozellikler, sablon);

  const label = [val(vals, 'marka') || (doc && doc.marka), val(vals, 'model') || (doc && doc.model), val(vals, 'seriNo') || (doc && doc.seriNo)].filter(Boolean).join(' ') || vals.barkod || '';
  if (!commit) { if (vals.barkod) ctx.barkodlar.add(vals.barkod); return { action, label }; }

  if (!doc) {
    const onEk = prefixOf(org || { slug: '' });
    let barkod = has(vals, 'barkod') ? vals.barkod : generateBarcode(onEk);
    while (!has(vals, 'barkod') && (ctx.barkodlar.has(barkod) || await Demirbase.exists({ barkod }))) barkod = generateBarcode(onEk);
    doc = new Demirbase({ barkod });
  }
  ctx.barkodlar.add(doc.barkod);
  if (tip) doc.ekipmanTipi = tip._id;
  if (org) doc.orgId = org._id;
  for (const k of ['marka', 'model', 'seriNo', 'nfcId', 'rfidEpc', 'notlar']) setIf(doc, vals, k);
  setIf(doc, vals, 'durum', 'durum', 'aktif');
  const eskiKonum = doc.konumId ? String(doc.konumId) : '';
  if (konumRef) doc.konumId = konumRef._id; else if (vals.konum === CLEAR) doc.konumId = null;
  if (typeof vals.insaragList === 'boolean') doc.insaragList = vals.insaragList;
  for (const k of ['satinaAlimTarihi', 'garantiBitis', 'sonBakimTarihi']) setIf(doc, vals, k, k, null);
  setIf(doc, vals, 'fiyatTutar', 'fiyat.tutar', undefined);
  setIf(doc, vals, 'fiyatBirim', 'fiyat.birim', 'TRY');
  setIf(doc, vals, 'faturaNo', 'fiyat.faturaNo');
  setIf(doc, vals, 'faturaTarih', 'fiyat.faturaTarih', undefined);
  for (const k of ['tifNo', 'sicilNo', 'teslimAlan', 'zimmetBelgeNo', 'edinmeSekli']) setIf(doc, vals, k, 'tkys.' + k);
  for (const k of ['tifTarih', 'zimmetTarih']) setIf(doc, vals, k, 'tkys.' + k, undefined);
  if (has(vals, 'fiyatTutar') && !doc.fiyat.birim) doc.set('fiyat.birim', 'TRY');
  if (ozellikler) doc.ozellikler = ozellikler;
  const kur = await applyKur(doc.fiyat, doc.satinaAlimTarihi);
  doc.set('fiyat', kur.fiyat);
  if (vals.sonBakimTarihi !== undefined) await doc.bakimHesapla();
  await doc.save();
  const yeniKonum = doc.konumId ? String(doc.konumId) : '';
  if (eskiKonum !== yeniKonum) await KONUM.hareketKaydet({ tur: 'ekipman', ekipman: doc._id, kaynak: eskiKonum || null, hedef: yeniKonum || null });
  return { action, label: `${label} · ${doc.barkod}` };
}

// Bakım kaydı (yalnız kapanmış geçmiş kayıtlar). Eşleştirme: barkod + tür + açılış + kapanış tarihi.
async function processMaintenance(vals, ctx, commit) {
  if (!has(vals, 'barkod')) throw new Error(t.data_err.required('barkod'));
  const d = await Demirbase.findOne({ barkod: vals.barkod }).select('_id');
  if (!d && !(ctx.barkodlar && ctx.barkodlar.has(vals.barkod))) throw new Error(t.data_err.equip_none(vals.barkod));
  for (const k of ['tur', 'acilisTarihi', 'kapanisTarihi']) if (!has(vals, k)) throw new Error(t.data_err.required(k));
  if (vals.kapanisTarihi < vals.acilisTarihi) throw new Error(t.maint_flash_date_order);
  const label = `${vals.barkod} · ${t['maint_type_' + vals.tur] || vals.tur} · ${fmtDate(vals.kapanisTarihi)}`;
  if (!d) return { action: 'create', label };                      // aynı dosyada yeni eklenecek ekipman (önizleme)
  const doc = await BakimKaydi.findOne({ demirbas: d._id, tur: vals.tur, acilisTarihi: vals.acilisTarihi, kapanisTarihi: vals.kapanisTarihi, aktif: true });
  const action = doc ? 'update' : 'create';
  if (!commit) return { action, label };
  const k = doc || new BakimKaydi({ demirbas: d._id, tur: vals.tur, durum: 'kapali', acilisTarihi: vals.acilisTarihi, kapanisTarihi: vals.kapanisTarihi });
  if (has(vals, 'yapan')) k.yapan = vals.yapan; else if (vals.yapan === CLEAR) k.yapan = '';
  if (has(vals, 'sonuc')) k.sonuc = vals.sonuc; else if (vals.sonuc === CLEAR) k.sonuc = '';
  if (has(vals, 'not')) k.not = vals.not; else if (vals.not === CLEAR) k.not = '';
  if (typeof vals.garantiKapsaminda === 'boolean') k.garantiKapsaminda = vals.garantiKapsaminda;
  if (!k.sonuc) k.sonuc = 'uygun';
  await k.save();
  await bakimTarihleriniYenile(d._id);
  return { action, label };
}

// ── Sarf ve Aksesuar ────────────────────────────────────────────────────────
const kodlar = v => String(v).split(/[\n;,]+/).map(x => x.trim()).filter(Boolean);
async function barkodKullanimda(b) {
  return !!(await Demirbase.exists({ barkod: b }) || await Konum.exists({ barkod: b }) || await Sarf.exists({ barkod: b }) || await Aksesuar.exists({ barkod: b }));
}

// Ortak bağlar: birim, konum, uyumlu ekipman tipleri (slug) ve ekipmanlar (barkod)
async function malzemeBaglari(vals, ctx, commit) {
  let org = null, konumRef = null, tipIds, ekipIds;
  if (has(vals, 'birim')) {
    org = await findOrgRef(vals.birim, ctx, ['ake', 'alt_birim']);
    if (!org) throw new Error(t.data_err.unit_none(vals.birim));
    if (org._pending && commit) throw new Error(t.data_err.unit_pending(vals.birim));
  }
  if (has(vals, 'konum')) {
    konumRef = await findKonumRef(vals.konum, ctx);
    if (!konumRef) throw new Error(t.data_err.konum_none(vals.konum));
    if (konumRef._pending && commit) throw new Error(t.data_err.konum_none(vals.konum));
    if (konumRef.aktif === false) throw new Error(t.depot_flash_target_bad);
  }
  if (vals.tipler === CLEAR) tipIds = [];
  else if (has(vals, 'tipler')) {
    tipIds = [];
    for (const slug of kodlar(vals.tipler)) {
      const tip = await EkipmanTipi.findOne({ slug }).select('_id');
      if (tip) tipIds.push(tip._id);
      else if (!(!commit && ctx.pendingType.includes(slug))) throw new Error(t.data_err.type_none(slug));
    }
  }
  if (vals.ekipmanlar === CLEAR) ekipIds = [];
  else if (has(vals, 'ekipmanlar')) {
    ekipIds = [];
    for (const kod of kodlar(vals.ekipmanlar)) {
      const d = await Demirbase.findOne({ barkod: kod }).select('_id');
      if (d) ekipIds.push(d._id);
      else if (!ctx.barkodlar.has(kod)) throw new Error(t.data_err.equip_none(kod));
    }
  }
  return { org, konumRef, tipIds, ekipIds };
}

function malzemeUygula(doc, vals, b) {
  if (b.org) doc.orgId = b.org._id;
  if (b.konumRef) doc.konumId = b.konumRef._id; else if (vals.konum === CLEAR) doc.konumId = null;
  if (b.tipIds) doc.ekipmanTipleri = b.tipIds;
  if (b.ekipIds) doc.ekipmanlar = b.ekipIds;
  for (const k of ['ad', 'marka', 'aciklama', 'nfcId', 'rfidEpc']) if (has(vals, k) || vals[k] === CLEAR) setIf(doc, vals, k);
  if (typeof vals.aktif === 'boolean') doc.aktif = vals.aktif;
}

async function processConsumable(vals, ctx, commit) {
  const b = await malzemeBaglari(vals, ctx, commit);
  let doc = null;
  if (has(vals, 'barkod')) doc = await Sarf.findOne({ barkod: vals.barkod });
  if (!doc && has(vals, 'ad') && b.org && !b.org._pending) doc = await Sarf.findOne({ ad: nameRe(vals.ad), orgId: b.org._id });
  const action = doc ? 'update' : 'create';
  if (!doc) {
    for (const k of ['ad', 'kategori', 'birim']) if (!has(vals, k)) throw new Error(t.data_err.required_new(k));
    if (has(vals, 'barkod') && (await barkodKullanimda(vals.barkod) || ctx.barkodlar.has(vals.barkod))) throw new Error(t.data_err.barcode_dup(vals.barkod));
  }
  const kategori = has(vals, 'kategori') ? vals.kategori : doc.kategori;
  const skt = vals.skt === CLEAR ? null : (vals.skt !== undefined ? vals.skt : (doc && doc.skt));
  const tett = vals.tett === CLEAR ? null : (vals.tett !== undefined ? vals.tett : (doc && doc.tett));
  if (Sarf.SKT_ZORUNLU.includes(kategori) && (!skt || !tett)) throw new Error(t.sup_err_skt_required);
  for (const k of ['miktar', 'uyariEsigi']) if (typeof vals[k] === 'number' && vals[k] < 0) throw new Error(t.sup_err_number);
  const label = `${(has(vals, 'ad') ? vals.ad : doc.ad)} (${t['sup_cat_' + kategori] || kategori})`;
  if (!commit) { if (vals.barkod) ctx.barkodlar.add(vals.barkod); return { action, label }; }

  if (!doc) doc = new Sarf({ barkod: has(vals, 'barkod') ? vals.barkod : await KONUM.benzersizBarkod(b.org ? b.org.slug : ''), ad: vals.ad, kategori, orgId: b.org._id });
  ctx.barkodlar.add(doc.barkod);
  const onceki = doc.isNew ? 0 : doc.miktar;
  malzemeUygula(doc, vals, b);
  if (has(vals, 'kategori')) doc.kategori = vals.kategori;
  if (has(vals, 'olcuBirimi')) doc.olcuBirimi = vals.olcuBirimi;
  if (typeof vals.uyariEsigi === 'number') doc.uyariEsigi = vals.uyariEsigi; else if (vals.uyariEsigi === CLEAR) doc.uyariEsigi = 0;
  if (vals.skt !== undefined) doc.skt = skt; if (vals.tett !== undefined) doc.tett = tett;
  if (typeof vals.miktar === 'number') doc.miktar = vals.miktar;
  await doc.save();
  if (doc.miktar !== onceki) {
    await SarfHareketi.create({ sarf: doc._id, tur: action === 'create' ? 'giris' : 'sayim', miktar: doc.miktar, onceki, sonraki: doc.miktar, aciklama: t.data_title });
  }
  return { action, label: `${label} · ${doc.barkod}` };
}

async function processAccessory(vals, ctx, commit) {
  const b = await malzemeBaglari(vals, ctx, commit);
  let doc = null;
  if (has(vals, 'barkod')) doc = await Aksesuar.findOne({ barkod: vals.barkod });
  if (!doc && has(vals, 'ad') && b.org && !b.org._pending) {
    const f = { ad: nameRe(vals.ad), orgId: b.org._id };
    for (const k of ['marka', 'model', 'seriNo']) if (has(vals, k)) f[k] = k === 'seriNo' ? vals[k] : nameRe(vals[k]);
    const list = await Aksesuar.find(f).limit(2);
    if (list.length > 1) throw new Error(t.data_err.equip_multi);
    doc = list[0] || null;
  }
  const action = doc ? 'update' : 'create';
  if (!doc) {
    for (const k of ['ad', 'birim']) if (!has(vals, k)) throw new Error(t.data_err.required_new(k));
    if (has(vals, 'barkod') && (await barkodKullanimda(vals.barkod) || ctx.barkodlar.has(vals.barkod))) throw new Error(t.data_err.barcode_dup(vals.barkod));
  }
  const label = [has(vals, 'ad') ? vals.ad : doc.ad, val(vals, 'marka'), val(vals, 'model')].filter(Boolean).join(' ');
  if (!commit) { if (vals.barkod) ctx.barkodlar.add(vals.barkod); return { action, label }; }

  if (!doc) doc = new Aksesuar({ barkod: has(vals, 'barkod') ? vals.barkod : await KONUM.benzersizBarkod(b.org ? b.org.slug : ''), ad: vals.ad, orgId: b.org._id });
  ctx.barkodlar.add(doc.barkod);
  malzemeUygula(doc, vals, b);
  for (const k of ['model', 'seriNo']) setIf(doc, vals, k);
  if (has(vals, 'durum')) doc.durum = vals.durum; else if (vals.durum === CLEAR) doc.durum = 'aktif';
  await doc.save();
  return { action, label: `${label} · ${doc.barkod}` };
}


// ─── Personel ────────────────────────────────────────────────────────────────

function ehliyetAyristir(text) {
  return String(text).split(';').map(x => x.trim()).filter(Boolean).map(part => {
    const [ad, tr] = part.split('|').map(x => x.trim());
    let gecerlilik = null;
    if (tr) { try { gecerlilik = parseDate(tr); } catch (e) { throw new Error(t.pers_err_date(tr)); } }
    return { ad: ad.slice(0, 100), gecerlilik };
  });
}

async function processPersonnel(vals, ctx, commit) {
  let doc = null;
  if (has(vals, 'tc')) {
    if (!Gizli.tcGecerli(vals.tc)) throw new Error(t.pers_err_tc);
    if (!Gizli.hazir()) throw new Error(t.pers_err_key);
    doc = await Personel.findOne({ tcHmac: Gizli.izle(vals.tc) });
  }
  if (!doc && has(vals, 'ad') && has(vals, 'soyad')) {
    const f = { ad: nameRe(vals.ad), soyad: nameRe(vals.soyad) };
    if (has(vals, 'dogumTarihi')) f.dogumTarihi = vals.dogumTarihi;
    const list = await Personel.find(f).limit(2);
    if (list.length > 1) throw new Error(t.data_err.pers_multi(`${vals.ad} ${vals.soyad}`));
    doc = list[0] || null;
  }
  const action = doc ? 'update' : 'create';
  const tur = has(vals, 'tur') ? vals.tur : (doc ? doc.tur : 'ic');
  let org = null;
  if (has(vals, 'birim')) {
    org = await findOrgRef(vals.birim, ctx, ['ake', 'alt_birim']);
    if (!org) throw new Error(t.data_err.unit_none(vals.birim));
    if (org._pending && commit) throw new Error(t.data_err.unit_pending(vals.birim));
  }
  if (!doc) {
    for (const k of ['ad', 'soyad']) if (!has(vals, k)) throw new Error(t.data_err.required_new(k));
    if (tur === 'ic' && !org) throw new Error(t.pers_err_org_required);
  }
  if (has(vals, 'kullaniciAdi')) {
    if (!/^[a-z0-9._-]{3,}$/.test(vals.kullaniciAdi.toLowerCase())) throw new Error(t.pers_err_username);
    const u = vals.kullaniciAdi.toLowerCase();
    const var_ = await Personel.findOne({ kullaniciAdi: u }).select('_id');
    if ((var_ && (!doc || String(var_._id) !== String(doc._id))) || ctx.kullanicilar.has(u)) throw new Error(t.pers_err_username_dup);
    ctx.kullanicilar.add(u);
  }
  let ehliyetler;
  if (vals.ehliyetler === CLEAR) ehliyetler = []; else if (has(vals, 'ehliyetler')) ehliyetler = ehliyetAyristir(vals.ehliyetler);
  const ad = has(vals, 'ad') ? vals.ad : doc.ad, soyad = has(vals, 'soyad') ? vals.soyad : doc.soyad;
  const label = `${ad} ${soyad}`;
  if (!commit) return { action, label };

  if (!doc) doc = new Personel({ ad, soyad });
  for (const k of ['ad', 'soyad', 'calistigiYer', 'unvan', 'telefon', 'eposta', 'adres', 'notlar']) if (has(vals, k) || vals[k] === CLEAR) setIf(doc, vals, k);
  if (has(vals, 'tur')) doc.tur = vals.tur;
  if (has(vals, 'sektor')) doc.sektor = vals.sektor;
  if (has(vals, 'ogrenim')) doc.ogrenim = vals.ogrenim; else if (vals.ogrenim === CLEAR) doc.ogrenim = '';
  if (has(vals, 'telsizCagriKodu')) doc.telsizCagriKodu = String(vals.telsizCagriKodu).toLocaleUpperCase('en-US').replace(/\s+/g, ''); else if (vals.telsizCagriKodu === CLEAR) doc.telsizCagriKodu = '';
  if (has(vals, 'kanGrubu')) doc.kanGrubu = vals.kanGrubu; else if (vals.kanGrubu === CLEAR) doc.kanGrubu = '';
  if (has(vals, 'ilDegisikligi')) doc.ilDegisikligi = vals.ilDegisikligi; else if (vals.ilDegisikligi === CLEAR) doc.ilDegisikligi = '';
  if (typeof vals.yedek === 'boolean') doc.yedek = vals.yedek;
  if (typeof vals.aktif === 'boolean') doc.aktif = vals.aktif;
  if (vals.dogumTarihi === CLEAR) doc.dogumTarihi = null; else if (vals.dogumTarihi) doc.dogumTarihi = vals.dogumTarihi;
  if (org) doc.orgId = org._id;
  if (has(vals, 'kullaniciAdi')) doc.kullaniciAdi = vals.kullaniciAdi.toLowerCase(); else if (vals.kullaniciAdi === CLEAR) doc.kullaniciAdi = undefined;
  doc.set('acilKisi.ad', has(vals, 'acilAd') ? vals.acilAd : (vals.acilAd === CLEAR ? '' : doc.acilKisi.ad));
  doc.set('acilKisi.yakinlik', has(vals, 'acilYakinlik') ? vals.acilYakinlik : (vals.acilYakinlik === CLEAR ? '' : doc.acilKisi.yakinlik));
  doc.set('acilKisi.telefon', has(vals, 'acilTelefon') ? vals.acilTelefon : (vals.acilTelefon === CLEAR ? '' : doc.acilKisi.telefon));
  if (has(vals, 'pasaportTur') || vals.pasaportTur === CLEAR) doc.set('pasaport.tur', val(vals, 'pasaportTur'));
  if (vals.pasaportGecerlilik === CLEAR) doc.set('pasaport.gecerlilik', null); else if (vals.pasaportGecerlilik) doc.set('pasaport.gecerlilik', vals.pasaportGecerlilik);
  if (vals.pasaportNo === CLEAR) { doc.set('pasaport.noSifreli', ''); doc.set('pasaport.noMaske', ''); }
  else if (has(vals, 'pasaportNo')) {
    if (!Gizli.hazir()) throw new Error(t.pers_err_key);
    doc.set('pasaport.noSifreli', Gizli.sifrele(vals.pasaportNo)); doc.set('pasaport.noMaske', Gizli.maske(vals.pasaportNo));
  }
  if (vals.tc === CLEAR) { doc.tcSifreli = ''; doc.tcHmac = ''; doc.tcMaske = ''; }
  else if (has(vals, 'tc')) { doc.tcSifreli = Gizli.sifrele(vals.tc); doc.tcHmac = Gizli.izle(vals.tc); doc.tcMaske = Gizli.maske(vals.tc); }
  if (ehliyetler) doc.ehliyetler = ehliyetler;
  await doc.save();
  return { action, label };
}

/** Personel eşleştirme (belge / zimmet aktarımları): T.C. kimlik no (HMAC) → ad + soyad (+ doğum tarihi). Bulunamazsa veya belirsizse hata verir. */
async function importKisi(vals) {
  let kisi = null;
  if (has(vals, 'tc')) {
    if (!Gizli.tcGecerli(vals.tc)) throw new Error(t.pers_err_tc);
    if (!Gizli.hazir()) throw new Error(t.pers_err_key);
    kisi = await Personel.findOne({ tcHmac: Gizli.izle(vals.tc) }).select('ad soyad');
  }
  if (!kisi) {
    if (!has(vals, 'ad') || !has(vals, 'soyad')) throw new Error(t.data_err.pdoc_person_none(has(vals, 'tc') ? '(T.C. kimlik no)' : '?'));
    const f = { ad: nameRe(vals.ad), soyad: nameRe(vals.soyad) };
    if (has(vals, 'dogumTarihi')) f.dogumTarihi = vals.dogumTarihi;
    const list = await Personel.find(f).select('ad soyad').limit(2);
    if (!list.length) throw new Error(t.data_err.pdoc_person_none(`${vals.ad} ${vals.soyad}`));
    if (list.length > 1) throw new Error(t.data_err.pdoc_person_multi(`${vals.ad} ${vals.soyad}`));
    kisi = list[0];
  }
  return kisi;
}

async function processPersonnelDocs(vals, ctx, commit) {
  const kisi = await importKisi(vals);
  if (!has(vals, 'belgeTuru')) throw new Error(t.data_err.required_new('belgeTuru'));
  const tur = await BelgeTuru.findOne({ $or: [{ ad: nameRe(vals.belgeTuru) }, { kod: nameRe(vals.belgeTuru) }] });
  if (!tur) throw new Error(t.data_err.pdoc_type_none(vals.belgeTuru));
  const f = { personel: kisi._id, tur: tur._id };
  if (has(vals, 'baslik')) f.baslik = nameRe(vals.baslik); else if (has(vals, 'belgeNo')) f.belgeNo = nameRe(vals.belgeNo);
  const list = await PersonelBelge.find(f).limit(2);
  if (!has(vals, 'baslik') && !has(vals, 'belgeNo') && list.length > 1) throw new Error(t.data_err.pdoc_multi(`${kisi.ad} ${kisi.soyad} / ${tur.ad}`));
  let doc = list[0] || null;
  const action = doc ? 'update' : 'create';
  const label = `${kisi.ad} ${kisi.soyad} — ${tur.ad}${has(vals, 'baslik') ? ' (' + vals.baslik + ')' : ''}`;
  const v1 = has(vals, 'verilisTarihi') ? vals.verilisTarihi : (doc ? doc.verilisTarihi : null), v2 = has(vals, 'gecerlilik') ? vals.gecerlilik : (doc ? doc.gecerlilik : null);
  if (v1 && v2 && v2 < v1) throw new Error(t.pdoc_err_order);
  if (!commit) return { action, label };

  if (!doc) doc = new PersonelBelge({ personel: kisi._id, tur: tur._id });
  for (const k of ['baslik', 'belgeNo', 'not']) if (vals[k] !== undefined) doc.set(k, val(vals, k));
  for (const k of ['verilisTarihi', 'gecerlilik']) { if (vals[k] === CLEAR) doc.set(k, null); else if (vals[k]) doc.set(k, vals[k]); }
  if (has(vals, 'uygunluk')) doc.uygunluk = vals.uygunluk; else if (vals.uygunluk === CLEAR) doc.uygunluk = '';
  if (typeof vals.aktif === 'boolean') doc.aktif = vals.aktif;
  await doc.save();
  return { action, label };
}

async function processPersonnelTraining(vals, ctx, commit) {
  const kisi = await importKisi(vals);
  if (!has(vals, 'egitimTuru')) throw new Error(t.data_err.required_new('egitimTuru'));
  if (!has(vals, 'tarih')) throw new Error(t.data_err.required_new('tarih'));
  const tur = await EgitimTuru.findOne({ ad: nameRe(vals.egitimTuru) });
  if (!tur) throw new Error(t.data_err.egitim_type_none(vals.egitimTuru));
  let saat;
  if (has(vals, 'saat')) { saat = Number(String(vals.saat).replace(',', '.')); if (!(saat >= 0 && saat <= 9999)) throw new Error(t.eg_err_hours); }
  const doc = await PersonelEgitim.findOne({ personel: kisi._id, tur: tur._id, tarih: vals.tarih });
  const action = doc ? 'update' : 'create';
  const label = `${kisi.ad} ${kisi.soyad} — ${tur.ad}`;
  const g = vals.gecerlilik === CLEAR ? null : (has(vals, 'gecerlilik') ? vals.gecerlilik : (doc ? doc.gecerlilik : null));
  if (g && g < vals.tarih) throw new Error(t.pdoc_err_order);
  if (tur.sureli && !g) throw new Error(t.eg_err_valid_req(tur.ad));
  if (!commit) return { action, label };

  const e = doc || new PersonelEgitim({ personel: kisi._id, tur: tur._id, tarih: vals.tarih });
  if (vals.gecerlilik === CLEAR) e.gecerlilik = null; else if (vals.gecerlilik) e.gecerlilik = vals.gecerlilik;
  for (const k of ['veren', 'belgeNo', 'not']) if (vals[k] !== undefined) e.set(k, val(vals, k));
  if (saat !== undefined) e.saat = saat;
  if (typeof vals.aktif === 'boolean') e.aktif = vals.aktif;
  await e.save();
  return { action, label };
}

async function processPersonnelKkd(vals, ctx, commit) {
  const kisi = await importKisi(vals);
  if (!has(vals, 'kalem')) throw new Error(t.data_err.required_new('kalem'));
  const kalem = await KkdKalemi.findOne({ ad: nameRe(vals.kalem) });
  if (!kalem) throw new Error(t.data_err.kkd_none(vals.kalem));
  const bedenler = KkdKalemi.bedenListesi(kalem.bedenler);
  let beden = has(vals, 'beden') ? String(vals.beden).trim() : '';
  if (bedenler.length) {
    const b = bedenler.find(x => x.toLocaleLowerCase('tr-TR') === beden.toLocaleLowerCase('tr-TR'));
    if (!b) throw new Error(beden ? t.kkd_err_size_bad(kalem.ad, bedenler.join(', ')) : t.kkd_err_size_req(kalem.ad));
    beden = b;
  } else if (beden) throw new Error(t.kkd_err_size_bad(kalem.ad, '—'));
  if (has(vals, 'adet') && !(vals.adet >= 1 && vals.adet <= 99)) throw new Error(t.kkd_err_qty);
  const f = { personel: kisi._id, kalem: kalem._id, beden };
  if (has(vals, 'teslimTarihi')) f.teslimTarihi = vals.teslimTarihi; else f.iadeTarihi = null;
  const list = await KkdZimmet.find(f).limit(2);
  if (list.length > 1) throw new Error(t.data_err.kkd_multi(`${kisi.ad} ${kisi.soyad} / ${kalem.ad}`));
  let doc = list[0] || null;
  const action = doc ? 'update' : 'create';
  const label = `${kisi.ad} ${kisi.soyad} — ${kalem.ad}${beden ? ' (' + beden + ')' : ''}`;
  const t1 = has(vals, 'teslimTarihi') ? vals.teslimTarihi : (doc ? doc.teslimTarihi : null);
  const t2 = vals.iadeTarihi === CLEAR ? null : (has(vals, 'iadeTarihi') ? vals.iadeTarihi : (doc ? doc.iadeTarihi : null));
  if (t1 && t2 && t2 < t1) throw new Error(t.kkd_err_return_order);
  if (!commit) return { action, label };

  if (!doc) doc = new KkdZimmet({ personel: kisi._id, kalem: kalem._id, beden });
  if (has(vals, 'adet')) doc.adet = vals.adet;
  for (const k of ['marka', 'model', 'renk']) if (vals[k] !== undefined) doc.set(k, val(vals, k));
  if (has(vals, 'teslimTarihi')) doc.teslimTarihi = vals.teslimTarihi;
  if (vals.iadeTarihi === CLEAR) doc.iadeTarihi = null; else if (vals.iadeTarihi) doc.iadeTarihi = vals.iadeTarihi;
  if (vals.not !== undefined) doc.set('not', val(vals, 'not'));
  if (typeof vals.aktif === 'boolean') doc.aktif = vals.aktif;
  await doc.save();
  return { action, label };
}

/** Ekip (alt birim) bul: slug ile */
async function importEkip(vals) {
  if (!has(vals, 'birim')) throw new Error(t.data_err.required_new('birim'));
  const org = await Organization.findOne({ slug: nameRe(vals.birim), kademe: 'alt_birim' }).select('ad slug aktif kademe ust');
  if (!org) throw new Error(t.data_err.team_none(vals.birim));
  return org;
}

const AKR_GECIS = { aktif: ['askida', 'iptal', 'cekildi'], askida: ['aktif', 'iptal', 'cekildi'] };

async function processAccreditations(vals, ctx, commit) {
  if (!has(vals, 'hedef')) throw new Error(t.data_err.required_new('hedef'));
  if (!has(vals, 'hizmetAlani')) throw new Error(t.data_err.required_new('hizmetAlani'));
  if (!has(vals, 'baslangic')) throw new Error(t.data_err.required_new('baslangic'));
  const alan = await HizmetAlani.findOne({ ad: nameRe(vals.hizmetAlani) });
  if (!alan) throw new Error(t.data_err.area_none(vals.hizmetAlani));
  let org = null, kisi = null, kapsam, ad;
  if (vals.hedef === 'ekip') {
    org = await importEkip(vals);
    kapsam = { hedef: 'ekip', org: org._id }; ad = org.ad;
  } else {
    kisi = await importKisi(vals);
    kapsam = { hedef: 'kisi', personel: kisi._id }; ad = `${kisi.ad} ${kisi.soyad}`;
  }
  const label = `${ad} — ${alan.ad}`;
  const f = { ...kapsam, hizmetAlani: alan._id, baslangic: vals.baslangic };
  const doc = await Akreditasyon.findOne(f);
  const action = doc ? 'update' : 'create';
  if (!doc && !has(vals, 'bitis')) throw new Error(t.data_err.required_new('bitis'));
  const bitis = has(vals, 'bitis') ? vals.bitis : doc.bitis;
  if (bitis <= vals.baslangic) throw new Error(t.akr_err_order);
  const { duzey } = await E.akrAlanKontrol(alan._id, has(vals, 'duzey') ? vals.duzey : (doc ? doc.duzey : ''));
  if (doc) {
    if (has(vals, 'durum') && vals.durum !== doc.durum && !(AKR_GECIS[doc.durum] || []).includes(vals.durum)) throw new Error(t.akr_err_transition);
    if (!commit) return { action, label };
    if (has(vals, 'belgeNo') || vals.belgeNo === CLEAR) doc.belgeNo = val(vals, 'belgeNo');
    if (has(vals, 'bitis')) doc.bitis = vals.bitis;
    if (vals.not !== undefined) doc.not = val(vals, 'not');
    if (has(vals, 'durum') && vals.durum !== doc.durum) { doc.durum = vals.durum; doc.durumTarihi = new Date(); }
    if (typeof vals.aktif === 'boolean') doc.aktif = vals.aktif;
    await doc.save();
    return { action, label };
  }
  // Yeni kayıt: yerli (aktif/askıda) ise normal kural (önceki kayıt kapanır, ekip üyeleri denetlenir);
  // geçmiş kayıt (iptal/çekildi/kapalı) ise yalnız tarihçe olarak eklenir.
  const gecmis = has(vals, 'durum') && !['aktif', 'askida'].includes(vals.durum);
  if (!commit) {
    if (!gecmis && org) await E.ekipAkrUyeKontrol(org, alan, duzey);
    return { action, label };
  }
  if (gecmis) {
    await Akreditasyon.create({ ...kapsam, hizmetAlani: alan._id, duzey, belgeNo: has(vals, 'belgeNo') ? vals.belgeNo : '', baslangic: vals.baslangic, bitis, durum: vals.durum, durumTarihi: new Date(), not: has(vals, 'not') ? vals.not : '', aktif: vals.aktif !== false });
  } else {
    const r = await E.akrKaydet({ ...kapsam, hizmetAlani: alan._id, duzey, belgeNo: has(vals, 'belgeNo') ? vals.belgeNo : '', baslangic: vals.baslangic, bitis, not: has(vals, 'not') ? vals.not : '' });
    if (vals.durum === 'askida') { r.kayit.durum = 'askida'; r.kayit.durumTarihi = new Date(); await r.kayit.save(); }
    if (vals.aktif === false) { r.kayit.aktif = false; await r.kayit.save(); }
  }
  return { action, label };
}

async function processTeamMembers(vals, ctx, commit) {
  const org = await importEkip(vals);
  const kisi = await importKisi(vals);
  const p = await Personel.findById(kisi._id).select('ad soyad aktif orgId').lean();
  const ad = `${p.ad} ${p.soyad}`;
  let doc = await EkipUyelik.findOne({ org: org._id, personel: p._id, aktif: true });
  const action = doc ? 'update' : 'create';
  const label = `${org.ad} — ${ad}`;
  const adlar = has(vals, 'gorevler') ? String(vals.gorevler).split(/[,;]/).map(x => x.trim()).filter(Boolean) : null;
  let gorevIds;
  if (adlar) {
    gorevIds = [];
    for (const g of adlar) {
      const kayit = await EkipGorevi.findOne({ ad: nameRe(g), aktif: true }).select('_id');
      if (!kayit) throw new Error(t.data_err.role_none(g));
      gorevIds.push(kayit._id);
    }
  } else if (vals.gorevler === CLEAR) gorevIds = [];
  if (doc) {
    if (vals.aktif === false) { if (commit) { doc.aktif = false; doc.cikis = new Date(); await doc.save(); } return { action, label }; }
    if (gorevIds) { const ids = await E.gorevKontrol(org._id, gorevIds, doc._id); if (commit) { doc.gorevler = ids; await doc.save(); } }
    return { action, label };
  }
  if (vals.aktif === false) throw new Error(t.data_err.member_inactive_new);
  if (!has(vals, 'giris')) throw new Error(t.data_err.required_new('giris'));
  await E.uyeKontrol(org, p);
  const ids = await E.gorevKontrol(org._id, gorevIds || []);
  if (!commit) return { action, label };
  await EkipUyelik.create({ org: org._id, personel: p._id, gorevler: ids, giris: vals.giris });
  return { action, label };
}

async function processTeamMentors(vals, ctx, commit) {
  const org = await importEkip(vals);
  const kisi = await importKisi(vals);
  const p = await Personel.findById(kisi._id).select('ad soyad aktif orgId').lean();
  const label = `${org.ad} — ${p.ad} ${p.soyad}`;
  const doc = await EkipMentor.findOne({ org: org._id, personel: p._id, aktif: true });
  if (doc) {
    if (vals.aktif === false && commit) { doc.aktif = false; doc.bitis = new Date(); await doc.save(); }
    return { action: 'update', label };
  }
  if (vals.aktif === false) throw new Error(t.data_err.member_inactive_new);
  if (!has(vals, 'baslangic')) throw new Error(t.data_err.required_new('baslangic'));
  await E.mentorKontrol(org, p);
  if (!commit) return { action: 'create', label };
  await EkipMentor.create({ org: org._id, personel: p._id, baslangic: vals.baslangic });
  return { action: 'create', label };
}

const PROCESSORS = { organization: processOrganization, categories: processCategory, types: processType, locations: processLocation, equipment: processEquipment, maintenance: processMaintenance, consumables: processConsumable, accessories: processAccessory, personnel: processPersonnel, personnel_docs: processPersonnelDocs, personnel_training: processPersonnelTraining, personnel_kkd: processPersonnelKkd, accreditations: processAccreditations, team_members: processTeamMembers, team_mentors: processTeamMentors };

/**
 * parsed: readFile çıktısı. commit=false önizleme yapar, veritabanına yazmaz.
 * Dönüş: { [id]: { results: [{satir, action, label, errors}], counts, unknown } }
 */
async function runImport(parsed, commit) {
  const ctx = { pendingOrg: [], pendingCat: [], pendingType: [], pendingKonum: [], barkodlar: new Set(), kullanicilar: new Set() };
  const report = {};
  for (const id of ORDER) {
    if (!parsed[id]) continue;
    const { rows, unknown } = parsed[id];
    const results = []; const counts = { create: 0, update: 0, error: 0 };
    for (const raw of rows) {
      const { vals, errors } = parseRow(id, raw);
      let out = { satir: raw._satir, action: 'error', label: '', errors };
      if (!errors.length) {
        try {
          const r = await PROCESSORS[id](vals, ctx, commit);
          out = { satir: raw._satir, action: r.action, label: r.label, errors: [] };
        } catch (e) {
          out.errors = [e.message];
        }
      }
      counts[out.action]++;
      results.push(out);
    }
    report[id] = { results, counts, unknown };
  }
  return report;
}

// ─── Dışa aktarım ─────────────────────────────────────────────────────────────

const fmtDate = d => (d ? new Date(d).toISOString().slice(0, 10) : '');
const boolOut = b => (b ? t.data_bool_yes : t.data_bool_no);

async function loadRows(id) {
  if (id === 'organization') {
    const all = await Organization.find().lean();
    const byId = new Map(all.map(o => [String(o._id), o]));
    const turKod = new Map((await require('../models/BirimTuru').find().select('kod').lean()).map(x => [String(x._id), x.kod]));
    const K = Organization.KADEME;
    all.sort((a, b) => K.indexOf(a.kademe) - K.indexOf(b.kademe) || String(a.slug || '').localeCompare(String(b.slug || '')) || a.ad.localeCompare(b.ad, 'tr'));
    return all.map(o => {
      const p = o.ust ? byId.get(String(o.ust)) : null;
      return { slug: o.slug || '', ad: o.ad, kisaAd: o.kisaAd || '', renk: o.renk || '', antetAdi: o.antetAdi || '', birimTuru: o.birimTuru ? (turKod.get(String(o.birimTuru)) || '') : '', kademe: o.kademe, ust: p ? (p.slug || p.ad) : '',
        merkezIl: o.merkezIl || '', adres: o.adres || '', telefon: o.telefon || '', email: o.email || '',
        aciklama: o.aciklama || '', aktif: boolOut(o.aktif !== false), olusturma: fmtDate(o.createdAt), guncelleme: fmtDate(o.updatedAt) };
    });
  }
  if (id === 'categories') {
    const kats = await AnaKategori.find().sort('sira').lean();
    const counts = await EkipmanTipi.aggregate([{ $group: { _id: '$anaKategori', n: { $sum: 1 } } }]);
    const cm = new Map(counts.map(c => [String(c._id), c.n]));
    return kats.map(k => ({ kod: k.kod, ad: k.ad, aciklama: k.aciklama || '', ikon: k.ikon || '', sira: k.sira ?? '', aktif: boolOut(k.aktif !== false), tipSayisi: cm.get(String(k._id)) || 0 }));
  }
  if (id === 'types') {
    const tipler = await EkipmanTipi.find().populate('anaKategori', 'kod').sort({ altKategori: 1 }).lean();
    const counts = await Demirbase.aggregate([{ $group: { _id: '$ekipmanTipi', n: { $sum: 1 } } }]);
    const cm = new Map(counts.map(c => [String(c._id), c.n]));
    return tipler.map(t => ({ slug: t.slug || '', anaKategori: t.anaKategori ? t.anaKategori.kod : '', altKategori: t.altKategori,
      tipNotu: t.tipNotu || '', aciklama: t.aciklama || '', melAciklama: t.melAciklama || '', bakimPeriyodu: t.bakimPeriyodu ?? '',
      kalibrasyonGerekli: boolOut(t.kalibrasyonGerekli), ozellikSablonu: formatSablon(t.ozellikSablonu), aktif: boolOut(t.aktif !== false),
      demirbasSayisi: cm.get(String(t._id)) || 0 }));
  }
  if (id === 'equipment') {
    const konumYolHaritasi = new Map((await KONUM.seciliListe()).map(k => [String(k._id), k.yol]));
    const list = await Demirbase.find()
      .populate({ path: 'ekipmanTipi', select: 'slug altKategori anaKategori', populate: { path: 'anaKategori', select: 'ad' } })
      .populate('orgId', 'ad slug').sort({ createdAt: 1 }).lean();
    return list.map(d => {
      const f = d.fiyat || {};
      const k = d.tkys || {};
      return { barkod: d.barkod, ekipmanTipi: d.ekipmanTipi ? d.ekipmanTipi.slug : '', birim: d.orgId ? (d.orgId.slug || d.orgId.ad) : '',
        marka: d.marka || '', model: d.model || '', seriNo: d.seriNo || '', durum: d.durum || '', konum: d.konumId ? (konumYolHaritasi.get(String(d.konumId)) || '') : '',
        insaragList: boolOut(d.insaragList), nfcId: d.nfcId || '', rfidEpc: d.rfidEpc || '',
        satinaAlimTarihi: fmtDate(d.satinaAlimTarihi), garantiBitis: fmtDate(d.garantiBitis), sonBakimTarihi: fmtDate(d.sonBakimTarihi),
        fiyatTutar: f.tutar ?? '', fiyatBirim: f.tutar != null ? (f.birim || 'TRY') : '', faturaNo: f.faturaNo || '', faturaTarih: fmtDate(f.faturaTarih),
        edinmeSekli: k.edinmeSekli || '', tifNo: k.tifNo || '', tifTarih: fmtDate(k.tifTarih),
        sicilNo: k.sicilNo || '', teslimAlan: k.teslimAlan || '',
        zimmetBelgeNo: k.zimmetBelgeNo || '', zimmetTarih: fmtDate(k.zimmetTarih),
        ozellikler: formatOzellikler(d.ozellikler), notlar: d.notlar || '',
        fiyatTL: f.tutarTL ?? '', fiyatEUR: f.tutarEUR ?? '', fiyatUSD: f.tutarUSD ?? '', tcmbKurTarih: fmtDate(f.tcmbKurTarih),
        tkysDurum: k.tifNo && String(k.tifNo).trim() ? t.equip_tkys_registered : t.equip_tkys_not_registered,
        anaKategoriAdi: d.ekipmanTipi && d.ekipmanTipi.anaKategori ? d.ekipmanTipi.anaKategori.ad : '',
        tipAdi: d.ekipmanTipi ? d.ekipmanTipi.altKategori : '', birimAdi: d.orgId ? d.orgId.ad : '',
        sonraBakimTarihi: fmtDate(d.sonraBakimTarihi), olusturma: fmtDate(d.createdAt), guncelleme: fmtDate(d.updatedAt) };
    });
  }
  if (id === 'locations') {
    const { map, yol, hepsi } = await KONUM.yolHaritasi();
    const orgler = await Organization.find({ _id: { $in: (await Konum.find({ tip: 'depo' }).select('orgId').lean()).map(k => k.orgId).filter(Boolean) } }).select('slug ad').lean();
    const orgMap = new Map(orgler.map(o => [String(o._id), o]));
    const say = new Map((await Demirbase.aggregate([{ $match: { konumId: { $ne: null } } }, { $group: { _id: '$konumId', n: { $sum: 1 } } }])).map(x => [String(x._id), x.n]));
    const full = await Konum.find().lean();
    return full.map(k => ({ k, y: yol(k) })).sort((a, b) => a.y.localeCompare(b.y, 'tr')).map(({ k, y }) => {
      const o = k.orgId ? orgMap.get(String(k.orgId)) : null;
      const u = k.ust ? map.get(String(k.ust)) : null;
      return { barkod: k.barkod || '', ad: k.ad, tip: k.tip, birim: o ? (o.slug || o.ad) : '', ust: u ? (u.barkod || u.ad) : '',
        tasinabilir: boolOut(k.tasinabilir), plaka: k.plaka || '', marka: k.marka || '', model: k.model || '', adres: k.adres || '', sorumlu: k.sorumlu || '', aciklama: k.aciklama || '',
        nfcId: k.nfcId || '', rfidEpc: k.rfidEpc || '', aktif: boolOut(k.aktif !== false), yol: y, ekipmanSayisi: say.get(String(k._id)) || 0 };
    });
  }
  if (id === 'maintenance') {
    const list = await BakimKaydi.find({ aktif: true, durum: 'kapali' })
      .populate({ path: 'demirbas', select: 'barkod marka model ekipmanTipi', populate: { path: 'ekipmanTipi', select: 'altKategori' } })
      .sort({ kapanisTarihi: 1 }).lean();
    return list.filter(k => k.demirbas).map(k => ({
      barkod: k.demirbas.barkod, tur: k.tur, acilisTarihi: fmtDate(k.acilisTarihi), kapanisTarihi: fmtDate(k.kapanisTarihi),
      yapan: k.yapan || '', sonuc: k.sonuc || '', garantiKapsaminda: boolOut(k.garantiKapsaminda), not: k.not || '',
      tipAdi: k.demirbas.ekipmanTipi ? k.demirbas.ekipmanTipi.altKategori : '', marka: k.demirbas.marka || '', model: k.demirbas.model || '',
      belge: k.belge && k.belge.ad ? k.belge.ad : '', olusturma: fmtDate(k.createdAt) }));
  }
  if (id === 'consumables' || id === 'accessories') {
    const Mod = id === 'consumables' ? Sarf : Aksesuar;
    const [list, orglar, { map, yol }] = await Promise.all([
      Mod.find().populate('ekipmanTipleri', 'slug').populate('ekipmanlar', 'barkod').sort('ad').lean(),
      Organization.find().select('slug ad').lean(), KONUM.yolHaritasi(),
    ]);
    const orgMap = new Map(orglar.map(o => [String(o._id), o]));
    return list.map(k => {
      const o = orgMap.get(String(k.orgId)), kn = k.konumId ? map.get(String(k.konumId)) : null;
      const ortak = { barkod: k.barkod || '', ad: k.ad, marka: k.marka || '', birim: o ? (o.slug || o.ad) : '', konum: kn ? (kn.barkod || kn.ad) : '',
        tipler: (k.ekipmanTipleri || []).map(x => x.slug).filter(Boolean).join('; '), ekipmanlar: (k.ekipmanlar || []).map(x => x.barkod).join('; '),
        aciklama: k.aciklama || '', nfcId: k.nfcId || '', rfidEpc: k.rfidEpc || '', aktif: boolOut(k.aktif !== false), yol: kn ? yol(kn) : '' };
      return id === 'consumables'
        ? { ...ortak, kategori: k.kategori, olcuBirimi: k.olcuBirimi, miktar: k.miktar, uyariEsigi: k.uyariEsigi, skt: fmtDate(k.skt), tett: fmtDate(k.tett) }
        : { ...ortak, model: k.model || '', seriNo: k.seriNo || '', durum: k.durum };
    });
  }
  if (id === 'personnel') {
    const [list, orglar] = await Promise.all([
      Personel.find().sort('ad soyad').collation({ locale: 'tr' }).lean(),
      Organization.find().select('slug ad').lean(),
    ]);
    const orgMap = new Map(orglar.map(o => [String(o._id), o]));
    const ehl = e => (e || []).map(x => x.ad + (x.gecerlilik ? '|' + fmtDate(x.gecerlilik) : '')).join('; ');
    return list.map(p => {
      const o = p.orgId ? orgMap.get(String(p.orgId)) : null, ac = p.acilKisi || {}, ps = p.pasaport || {};
      return { tcMaske: p.tcMaske || '', ad: p.ad, soyad: p.soyad, dogumTarihi: fmtDate(p.dogumTarihi), tur: p.tur, sektor: p.sektor, calistigiYer: p.calistigiYer || '',
        yedek: boolOut(!!p.yedek), birim: o ? (o.slug || o.ad) : '', unvan: p.unvan || '', ogrenim: p.ogrenim || '', kanGrubu: p.kanGrubu || '', telsizCagriKodu: p.telsizCagriKodu || '',
        telefon: p.telefon || '', eposta: p.eposta || '', adres: p.adres || '', acilAd: ac.ad || '', acilYakinlik: ac.yakinlik || '', acilTelefon: ac.telefon || '',
        pasaportTur: ps.tur || '', pasaportGecerlilik: fmtDate(ps.gecerlilik), ilDegisikligi: p.ilDegisikligi || '', ehliyetler: ehl(p.ehliyetler),
        kullaniciAdi: p.kullaniciAdi || '', notlar: p.notlar || '', aktif: boolOut(p.aktif !== false), olusturma: fmtDate(p.createdAt) };
    });
  }
  if (id === 'personnel_docs') {
    const [list, kisiler, turler, orglar] = await Promise.all([
      PersonelBelge.find().lean(),
      Personel.find().select('ad soyad dogumTarihi orgId').lean(),
      BelgeTuru.find().select('ad').lean(),
      Organization.find().select('slug ad').lean(),
    ]);
    const km = new Map(kisiler.map(k => [String(k._id), k])), tm = new Map(turler.map(x => [String(x._id), x])), om = new Map(orglar.map(o => [String(o._id), o]));
    return list.map(b => ({ b, k: km.get(String(b.personel)) })).filter(x => x.k)
      .sort((a, c) => `${a.k.ad} ${a.k.soyad}`.localeCompare(`${c.k.ad} ${c.k.soyad}`, 'tr'))
      .map(({ b, k }) => {
        const o = k.orgId ? om.get(String(k.orgId)) : null, tr = tm.get(String(b.tur));
        return { ad: k.ad, soyad: k.soyad, dogumTarihi: fmtDate(k.dogumTarihi), belgeTuru: tr ? tr.ad : '', baslik: b.baslik || '', belgeNo: b.belgeNo || '',
          verilisTarihi: fmtDate(b.verilisTarihi), gecerlilik: fmtDate(b.gecerlilik), uygunluk: b.uygunluk || '', not: b.not || '', aktif: boolOut(b.aktif !== false),
          dosya: (b.dosyalar || []).some(f => f.aktif !== false) ? t.data_bool_yes : t.data_bool_no, birim: o ? (o.slug || o.ad) : '' };
      });
  }
  if (id === 'personnel_training') {
    const [list, kisiler, turler, orglar] = await Promise.all([
      PersonelEgitim.find().lean(),
      Personel.find().select('ad soyad dogumTarihi orgId').lean(),
      EgitimTuru.find().select('ad').lean(),
      Organization.find().select('slug ad').lean(),
    ]);
    const km = new Map(kisiler.map(k => [String(k._id), k])), tm = new Map(turler.map(x => [String(x._id), x])), om = new Map(orglar.map(o => [String(o._id), o]));
    return list.map(b => ({ b, k: km.get(String(b.personel)) })).filter(x => x.k)
      .sort((a, c) => `${a.k.ad} ${a.k.soyad}`.localeCompare(`${c.k.ad} ${c.k.soyad}`, 'tr'))
      .map(({ b, k }) => {
        const o = k.orgId ? om.get(String(k.orgId)) : null, tr = tm.get(String(b.tur));
        return { ad: k.ad, soyad: k.soyad, dogumTarihi: fmtDate(k.dogumTarihi), egitimTuru: tr ? tr.ad : '', tarih: fmtDate(b.tarih), gecerlilik: fmtDate(b.gecerlilik),
          veren: b.veren || '', saat: b.saat === null || b.saat === undefined ? '' : b.saat, belgeNo: b.belgeNo || '', not: b.not || '', aktif: boolOut(b.aktif !== false),
          dosya: (b.dosyalar || []).some(f => f.aktif !== false) ? t.data_bool_yes : t.data_bool_no, birim: o ? (o.slug || o.ad) : '' };
      });
  }
  if (id === 'personnel_kkd') {
    const [list, kisiler, kalemler, orglar] = await Promise.all([
      KkdZimmet.find().lean(),
      Personel.find().select('ad soyad dogumTarihi orgId').lean(),
      KkdKalemi.find().select('ad').lean(),
      Organization.find().select('slug ad').lean(),
    ]);
    const km = new Map(kisiler.map(k => [String(k._id), k])), lm = new Map(kalemler.map(x => [String(x._id), x])), om = new Map(orglar.map(o => [String(o._id), o]));
    return list.map(z => ({ z, k: km.get(String(z.personel)) })).filter(x => x.k)
      .sort((a, c) => `${a.k.ad} ${a.k.soyad}`.localeCompare(`${c.k.ad} ${c.k.soyad}`, 'tr'))
      .map(({ z, k }) => {
        const o = k.orgId ? om.get(String(k.orgId)) : null, kl = lm.get(String(z.kalem));
        return { ad: k.ad, soyad: k.soyad, dogumTarihi: fmtDate(k.dogumTarihi), kalem: kl ? kl.ad : '', beden: z.beden || '', marka: z.marka || '', model: z.model || '', renk: z.renk || '', adet: z.adet || 1,
          teslimTarihi: fmtDate(z.teslimTarihi), iadeTarihi: fmtDate(z.iadeTarihi), not: z.not || '', aktif: boolOut(z.aktif !== false), birim: o ? (o.slug || o.ad) : '' };
      });
  }

  if (id === 'accreditations') {
    const [list, kisiler, orglar, alanlar] = await Promise.all([
      Akreditasyon.find().lean(),
      Personel.find().select('ad soyad dogumTarihi').lean(),
      Organization.find().select('slug ad').lean(),
      HizmetAlani.find().select('ad').lean(),
    ]);
    const km = new Map(kisiler.map(k => [String(k._id), k])), om = new Map(orglar.map(o => [String(o._id), o])), am = new Map(alanlar.map(a => [String(a._id), a]));
    const uyariGun = Number(await Ayar.al('akrUyariGun', Ayar.VARSAYILAN.akrUyariGun)) || 90;
    return list.map(a => {
      const o = a.org ? om.get(String(a.org)) : null, k = a.personel ? km.get(String(a.personel)) : null, al = am.get(String(a.hizmetAlani));
      return { hedef: a.hedef, birim: o ? (o.slug || o.ad) : '', ad: k ? k.ad : '', soyad: k ? k.soyad : '', dogumTarihi: k ? fmtDate(k.dogumTarihi) : '',
        hizmetAlani: al ? al.ad : '', duzey: a.duzey || '', belgeNo: a.belgeNo || '', baslangic: fmtDate(a.baslangic), bitis: fmtDate(a.bitis),
        durum: a.durum, not: a.not || '', aktif: boolOut(a.aktif !== false), gorunen: t['akr_state_' + AKR.gorunen(a, uyariGun).durum] || '', ekipAdi: o ? o.ad : '' };
    }).sort((a, c) => `${a.ekipAdi}${a.ad} ${a.soyad}${a.hizmetAlani}`.localeCompare(`${c.ekipAdi}${c.ad} ${c.soyad}${c.hizmetAlani}`, 'tr'));
  }
  if (id === 'team_members' || id === 'team_mentors') {
    const M = id === 'team_members' ? EkipUyelik : EkipMentor;
    const [list, kisiler, orglar, gorevler] = await Promise.all([
      M.find().lean(),
      Personel.find().select('ad soyad dogumTarihi').lean(),
      Organization.find().select('slug ad').lean(),
      EkipGorevi.find().select('ad').lean(),
    ]);
    const km = new Map(kisiler.map(k => [String(k._id), k])), om = new Map(orglar.map(o => [String(o._id), o])), gm = new Map(gorevler.map(g => [String(g._id), g]));
    return list.map(u => ({ u, k: km.get(String(u.personel)), o: om.get(String(u.org)) })).filter(x => x.k && x.o)
      .sort((a, c) => `${a.o.ad}${a.k.ad} ${a.k.soyad}`.localeCompare(`${c.o.ad}${c.k.ad} ${c.k.soyad}`, 'tr'))
      .map(({ u, k, o }) => id === 'team_members'
        ? { birim: o.slug || o.ad, ad: k.ad, soyad: k.soyad, dogumTarihi: fmtDate(k.dogumTarihi), gorevler: (u.gorevler || []).map(g => (gm.get(String(g)) || {}).ad).filter(Boolean).join(', '), giris: fmtDate(u.giris), aktif: boolOut(u.aktif !== false), ekipAdi: o.ad }
        : { birim: o.slug || o.ad, ad: k.ad, soyad: k.soyad, dogumTarihi: fmtDate(k.dogumTarihi), baslangic: fmtDate(u.baslangic), aktif: boolOut(u.aktif !== false), ekipAdi: o.ad });
  }
  throw new Error(t.data_err.unknown_module);
}

async function loadRefLists() {
  const [kats, tipler, orglar] = await Promise.all([
    AnaKategori.find({ aktif: true }).sort('sira').select('kod').lean(),
    EkipmanTipi.find({ aktif: true }).sort('slug').select('slug').lean(),
    Organization.find({ kademe: { $in: ['ake', 'alt_birim'] }, aktif: true }).sort('slug').select('slug').lean(),
  ]);
  return {
    anaKategori: kats.map(k => k.kod),
    ekipmanTipi: tipler.map(t => t.slug).filter(Boolean),
    birim: orglar.map(o => o.slug).filter(Boolean),
  };
}

const NAVY = 'FF1F3864', RED = 'FFC00000', AMBER = 'FFBF8F00', GREY = 'FF7F7F7F';
const headFill = req => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: req === 'Y' ? RED : req === 'C' ? AMBER : req === 'X' ? GREY : NAVY } });
const FONT = { name: 'Arial', size: 10 };

/**
 * ids: modül listesi · rowsById: { id: [satır nesneleri] } · refs: loadRefLists() çıktısı (isteğe bağlı)
 * withExportCols: rapor sütunları dahil edilsin mi (dışa aktarımda true, şablonda false)
 */
async function buildWorkbook(ids, rowsById, refs, withExportCols) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'AKEKOS';
  wb.created = new Date();

  // Genel kurallar
  const g = wb.addWorksheet(t.data_xlsx_general_sheet);
  g.columns = [{ width: 120 }];
  GENEL_KURALLAR.forEach(([text, kind], i) => {
    const c = g.getCell(i + 1, 1);
    c.value = text;
    c.font = kind === 'title' ? { name: 'Arial', bold: true, size: 14 } : kind === 'h' ? { name: 'Arial', bold: true, size: 11, color: { argb: NAVY } } : FONT;
    c.alignment = { wrapText: true, vertical: 'top' };
  });

  // Listeler
  const ls = wb.addWorksheet(t.data_xlsx_lists_sheet);
  const listCols = {};
  const lists = [];
  const seen = new Set();
  for (const id of ids) for (const f of ENTITIES[id].fields) {
    if (f.type === 'enum' || f.type === 'bool') {
      const name = f.key === 'merkezIl' ? 'il' : f.type === 'bool' ? 'evet_hayir' : f.key;
      if (!seen.has(name)) { seen.add(name); lists.push([name, optionsOf(f)]); }
      listCols[`${id}.${f.key}`] = name;
    }
  }
  if (refs) for (const [k, arr] of Object.entries(refs)) { lists.push([k, arr.map(x => [x, ''])]); }
  const listRange = {};
  lists.forEach(([name, opts], i) => {
    const col = i * 2 + 1;
    ls.getCell(1, col).value = name;
    ls.getCell(1, col + 1).value = t.data_meaning;
    [col, col + 1].forEach(c => { const x = ls.getCell(1, c); x.font = { ...FONT, bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = headFill('N'); });
    opts.forEach(([v, lab], r) => { ls.getCell(r + 2, col).value = v; ls.getCell(r + 2, col + 1).value = lab; });
    ls.getColumn(col).width = 22; ls.getColumn(col + 1).width = 28;
    const L = colLetter(col);
    if (opts.length) listRange[name] = `${t.data_xlsx_lists_sheet}!$${L}$2:$${L}$${opts.length + 1}`;
  });

  for (const id of ids) {
    const e = ENTITIES[id];
    const fields = withExportCols ? e.fields : importFields(id);

    // Kılavuz
    const k = wb.addWorksheet(`${t.data_xlsx_guide_prefix}${e.sheet}`.slice(0, 31));
    k.getCell('A1').value = t.data_xlsx_guide_title(e.title);
    k.getCell('A1').font = { name: 'Arial', bold: true, size: 13 };
    k.getCell('A2').value = `${t.data_sheet_name}: ${e.sheet} · ${e.keyNote}`;
    k.getCell('A3').value = e.orderNote;
    ['A2', 'A3'].forEach(a => { k.getCell(a).font = FONT; });
    const hdr = [t.data_col, t.data_col_tr, t.data_req, t.data_type, t.data_format, t.data_desc, t.data_example];
    hdr.forEach((h, j) => { const c = k.getCell(5, j + 1); c.value = h; c.font = { ...FONT, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = headFill('N'); });
    e.fields.forEach((f, i) => {
      const r = i + 6;
      [f.key, f.label, REQ_LABEL[f.req], TYPE_LABEL[f.type], f.format, f.desc, f.example].forEach((v, j) => {
        const c = k.getCell(r, j + 1); c.value = v || ''; c.font = FONT; c.alignment = { wrapText: true, vertical: 'top' };
      });
      const c = k.getCell(r, 1); c.fill = headFill(f.req); c.font = { ...FONT, bold: true, color: { argb: 'FFFFFFFF' } };
    });
    [22, 24, 16, 12, 32, 60, 30].forEach((w, j) => { k.getColumn(j + 1).width = w; });
    k.views = [{ state: 'frozen', ySplit: 5 }];

    // Veri sayfası
    const ws = wb.addWorksheet(e.sheet);
    ws.columns = fields.map(f => ({ header: f.key, key: f.key, width: Math.max(12, Math.min(40, f.key.length + 6)), style: { font: FONT, numFmt: f.type === 'text' ? '@' : undefined } }));
    fields.forEach((f, j) => {
      const c = ws.getCell(1, j + 1);
      c.font = { ...FONT, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = headFill(f.req);
      c.note = `${f.label} — ${REQ_LABEL[f.req]}\n${f.format}`;
    });
    (rowsById[id] || []).forEach(r => ws.addRow(fields.map(f => r[f.key] ?? '')));
    const maxRow = Math.max(500, (rowsById[id] || []).length + 200);
    fields.forEach((f, j) => {
      let rng = listRange[listCols[`${id}.${f.key}`]];
      if (!rng && refs) {
        const refKey = (id === 'types' && f.key === 'anaKategori') ? 'anaKategori' : ((['equipment', 'locations', 'consumables', 'accessories', 'personnel'].includes(id)) && (f.key === 'ekipmanTipi' || f.key === 'birim')) ? f.key : null;
        if (refKey) rng = listRange[refKey];
      }
      if (!rng) return;
      const strict = f.type === 'enum' || f.type === 'bool';
      const L = colLetter(j + 1);
      ws.dataValidations.add(`${L}2:${L}${maxRow}`, {
        type: 'list', allowBlank: true, formulae: [rng],
        showErrorMessage: strict, errorStyle: strict ? 'stop' : 'warning',
        errorTitle: t.data_xlsx_valid_title, error: t.data_xlsx_valid_msg,
      });
    });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }
  // Veri sayfaları önde dursun: Genel, (Kılavuz, veri)…, Listeler
  ls.orderNo = 999;
  wb.worksheets.sort((a, b) => (a.orderNo || 0) - (b.orderNo || 0));
  return wb;
}

const TYPE_LABEL = t.data_type_label;

function colLetter(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

const GENEL_KURALLAR = t.data_rules;

async function workbookBuffer(wb) { return Buffer.from(await wb.xlsx.writeBuffer()); }

function toCsv(id, rows, withExportCols) {
  const fields = withExportCols ? ENTITIES[id].fields : importFields(id);
  const esc = v => { const s = String(v ?? ''); return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [fields.map(f => f.key).join(';'), ...rows.map(r => fields.map(f => esc(r[f.key])).join(';'))];
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function toJson(ids, rowsById) {
  const out = {};
  for (const id of ids) out[ENTITIES[id].sheet] = rowsById[id] || [];
  return JSON.stringify(out, null, 2);
}

async function buildReportWorkbook(parsed, report) {
  const wb = new ExcelJS.Workbook();
  const AD = { create: t.data_act_created, update: t.data_act_updated, error: t.data_act_error };
  const RC = t.data_xlsx_report_cols;
  for (const id of ORDER) {
    if (!report[id]) continue;
    const ws = wb.addWorksheet(ENTITIES[id].sheet);
    const fields = importFields(id);
    ws.columns = [{ header: RC.satir, width: 8 }, { header: RC.sonuc, width: 14 }, { header: RC.hata, width: 60 }, ...fields.map(f => ({ header: f.key, width: 18 }))];
    ws.getRow(1).font = { ...FONT, bold: true };
    const rawBySatir = new Map((parsed[id].rows || []).map(r => [r._satir, r]));
    for (const r of report[id].results) {
      const raw = rawBySatir.get(r.satir) || {};
      const row = ws.addRow([r.satir, AD[r.action], r.errors.join(' · '), ...fields.map(f => { const v = cellToPlain(raw[f.key]); return v instanceof Date ? fmtDate(v) : v; })]);
      if (r.action === 'error') row.getCell(2).font = { ...FONT, bold: true, color: { argb: RED } };
    }
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }
  return wb;
}

module.exports = {
  ENTITIES, ORDER, REQ_LABEL, TYPE_LABEL, GENEL_KURALLAR,
  readFile, runImport, loadRows, loadRefLists,
  buildWorkbook, workbookBuffer, toCsv, toJson, buildReportWorkbook,
  importFields, optionsOf,
  // testler için
  _internal: { parseSablon, formatSablon, parseOzellikler, parseCsvText, parseValue },
};
