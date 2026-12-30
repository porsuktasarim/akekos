const mongoose = require('mongoose');

/** Ekip (alt birim) üyeliği. gorevler: ekip içi görevler (birden fazla olabilir). Çıkarma = pasife alma (cikis tarihi yazılır). */
const EkipUyelikSchema = new mongoose.Schema({
  org:      { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  personel: { type: mongoose.Schema.Types.ObjectId, ref: 'Personel', required: true },
  gorevler: [{ type: mongoose.Schema.Types.ObjectId, ref: 'EkipGorevi' }],
  giris:    { type: Date, default: Date.now },
  cikis:    { type: Date, default: null },
  aktif:    { type: Boolean, default: true },
  yetkinlikler: [{ type: String }],               // operasyonda üstlenebileceği roller (utils/operasyon.js ROLLER anahtarları: hazmat, ulaştırma…); birden fazla olabilir
  aramaDahil: { type: Boolean, default: true },   // ekibin arama (çağrı) listesinde yer alır
  aramaUst: { type: mongoose.Schema.Types.ObjectId, ref: 'EkipUyelik', default: null },
  aramaBaslatan: { type: Boolean, default: false },
  aramaGrup: { type: String, default: '', trim: true },
  aramaSira:  { type: Number, default: 0 },       // arama listesindeki sıra (küçük önce; eşitse ada göre)
}, { timestamps: true });

// Aynı kişi aynı ekipte aynı anda tek aktif üyeliğe sahip olur
EkipUyelikSchema.index({ org: 1, personel: 1 }, { unique: true, partialFilterExpression: { aktif: true } });
EkipUyelikSchema.index({ personel: 1, aktif: 1 });

module.exports = mongoose.model('EkipUyelik', EkipUyelikSchema);
