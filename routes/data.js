'use strict';
/**
 * Toplu veri aktarımı — /data
 *   GET  /data                         → modül kartları, şablon ve dışa aktarım bağlantıları
 *   GET  /data/:entity/guide           → kılavuz (sütun listesi)
 *   GET  /data/:entity/template.xlsx   → boş şablon (kılavuz + listeler dahil)
 *   GET  /data/:entity/export.:fmt     → dışa aktarım (xlsx | csv | json)
 *   GET  /data/:entity/import          → yükleme formu
 *   POST /data/:entity/import          → dosyayı oku, önizle (veritabanına yazmaz)
 *   POST /data/:entity/import/commit   → önizlenen dosyayı yaz
 *   GET  /data/report.xlsx             → son içe aktarımın satır bazında sonucu
 * :entity = organization | categories | types | equipment | maintenance | all
 */
const express = require('express');
const multer  = require('multer');
const io      = require('../utils/dataIO');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

const ENTITY_IDS = [...io.ORDER, 'all'];
const idsOf = e => (e === 'all' ? io.ORDER : [e]);
const titleOf = (e, t) => (e === 'all' ? t.data_all_modules : io.ENTITIES[e].title);
const stamp = () => new Date().toISOString().slice(0, 10);
const t0 = require('../lang/tr');
const fileBase = e => `akekos-${e === 'all' ? t0.data_file_all : io.ENTITIES[e].sheet}`;

router.param('entity', (req, res, next, e) => {
  if (!ENTITY_IDS.includes(e)) return res.status(404).send('<h1>404</h1>');
  next();
});

function sendXlsx(res, buf, name) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.send(buf);
}

// ─── Ana sayfa ────────────────────────────────────────────────────────────────
router.get('/', (req, res) => {
  res.render('data/index', { ENTITIES: io.ENTITIES, ORDER: io.ORDER });
});

// ─── Son rapor ────────────────────────────────────────────────────────────────
router.get('/report.xlsx', async (req, res, next) => {
  try {
    const last = req.session.dataImportLast;
    if (!last) { req.flash('hata', res.locals.t.data_no_report); return res.redirect('/data'); }
    const wb = await io.buildReportWorkbook(last.parsed, last.report);
    sendXlsx(res, await io.workbookBuffer(wb), `akekos-${t0.data_file_report}-${stamp()}.xlsx`);
  } catch (e) { next(e); }
});

// ─── Kılavuz ──────────────────────────────────────────────────────────────────
router.get('/:entity/guide', (req, res) => {
  const e = req.params.entity;
  res.render('data/import', {
    entity: e, ids: idsOf(e), title: titleOf(e, res.locals.t),
    ENTITIES: io.ENTITIES, REQ_LABEL: io.REQ_LABEL, TYPE_LABEL: io.TYPE_LABEL, optionsOf: io.optionsOf,
    preview: null, result: null, guideOnly: true,
  });
});

// ─── Şablon ───────────────────────────────────────────────────────────────────
router.get('/:entity/template.xlsx', async (req, res, next) => {
  try {
    const e = req.params.entity;
    const refs = await io.loadRefLists();
    const wb = await io.buildWorkbook(idsOf(e), {}, refs, false);
    sendXlsx(res, await io.workbookBuffer(wb), `${fileBase(e)}-${t0.data_file_template}.xlsx`);
  } catch (err) { next(err); }
});

// ─── Dışa aktarım ─────────────────────────────────────────────────────────────
router.get('/:entity/export.:fmt', async (req, res, next) => {
  try {
    const e = req.params.entity;
    const fmt = req.params.fmt;
    const ids = idsOf(e);
    const rowsById = {};
    for (const id of ids) rowsById[id] = await io.loadRows(id);

    if (fmt === 'xlsx') {
      const refs = await io.loadRefLists();
      const wb = await io.buildWorkbook(ids, rowsById, refs, true);
      return sendXlsx(res, await io.workbookBuffer(wb), `${fileBase(e)}-${stamp()}.xlsx`);
    }
    if (fmt === 'csv') {
      if (e === 'all') { req.flash('hata', res.locals.t.data_csv_single); return res.redirect('/data'); }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${io.ENTITIES[e].sheet}.csv"`);
      return res.send(io.toCsv(e, rowsById[e], true));
    }
    if (fmt === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileBase(e)}-${stamp()}.json"`);
      return res.send(io.toJson(ids, rowsById));
    }
    res.status(404).send('<h1>404</h1>');
  } catch (err) { next(err); }
});

// ─── İçe aktarım: form ────────────────────────────────────────────────────────
router.get('/:entity/import', (req, res) => {
  const e = req.params.entity;
  res.render('data/import', {
    entity: e, ids: idsOf(e), title: titleOf(e, res.locals.t),
    ENTITIES: io.ENTITIES, REQ_LABEL: io.REQ_LABEL, TYPE_LABEL: io.TYPE_LABEL, optionsOf: io.optionsOf,
    preview: null, result: null, guideOnly: false,
  });
});

// ─── İçe aktarım: önizleme ────────────────────────────────────────────────────
router.post('/:entity/import', upload.single('dosya'), async (req, res) => {
  const e = req.params.entity;
  const t = res.locals.t;
  try {
    if (!req.file) throw new Error(t.data_no_file);
    const parsed = await io.readFile(req.file.buffer, req.file.originalname, e);
    const report = await io.runImport(parsed, false);
    // exceljs tarih nesneleri session'da metne dönüşür; satırları düz değerlerle sakla
    req.session.dataImportPending = { entity: e, filename: req.file.originalname, parsed: JSON.parse(JSON.stringify(parsed)) };
    res.render('data/import', {
      entity: e, ids: idsOf(e), title: titleOf(e, t),
      ENTITIES: io.ENTITIES, REQ_LABEL: io.REQ_LABEL, TYPE_LABEL: io.TYPE_LABEL, optionsOf: io.optionsOf,
      preview: { filename: req.file.originalname, report }, result: null, guideOnly: false,
    });
  } catch (err) {
    req.flash('hata', t.data_read_err + err.message);
    res.redirect(`/data/${e}/import`);
  }
});

// ─── İçe aktarım: onay ve yazma ───────────────────────────────────────────────
router.post('/:entity/import/commit', async (req, res) => {
  const e = req.params.entity;
  const t = res.locals.t;
  const pending = req.session.dataImportPending;
  if (!pending || pending.entity !== e) {
    req.flash('hata', t.data_no_pending);
    return res.redirect(`/data/${e}/import`);
  }
  try {
    const report = await io.runImport(pending.parsed, true);
    req.session.dataImportPending = null;
    req.session.dataImportLast = { parsed: pending.parsed, report, filename: pending.filename, at: new Date().toISOString() };
    console.log(`[Veri aktarımı] ${req.session.user ? req.session.user.ad : '?'} · ${pending.filename} · ` +
      Object.entries(report).map(([id, r]) => `${id}: +${r.counts.create} ~${r.counts.update} !${r.counts.error}`).join(' | '));
    res.render('data/import', {
      entity: e, ids: idsOf(e), title: titleOf(e, t),
      ENTITIES: io.ENTITIES, REQ_LABEL: io.REQ_LABEL, TYPE_LABEL: io.TYPE_LABEL, optionsOf: io.optionsOf,
      preview: null, result: { filename: pending.filename, report }, guideOnly: false,
    });
  } catch (err) {
    req.flash('hata', t.data_commit_err + err.message);
    res.redirect(`/data/${e}/import`);
  }
});

module.exports = router;
