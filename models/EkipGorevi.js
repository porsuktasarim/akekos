const mongoose = require('mongoose');

/** Ekip içi görev (yetki: aşama 3B — utils/yetki.js) (Ekip Lideri, Ekip Lideri Yardımcısı, Tim Lideri, Üye …) — Ayarlar'dan yönetilir. enFazla: bir alt birimde bu görevi taşıyabilecek en çok kişi (boş = sınırsız). */
const EkipGoreviSchema = new mongoose.Schema({
  ad:      { type: String, required: true, trim: true, unique: true },
  enFazla: { type: Number, default: null, min: 1 },
  yetki:   { type: String, enum: ['yok', 'duzenle', 'yonet'], default: 'yok' },   // yok: yalnız kendi ekip sayfasını görür · duzenle: ekibin kişilerini görür/düzenler · yonet: ayrıca pasife alır, TC gösterir, ekibi yönetir
  sira:    { type: Number, default: 100 },
  aktif:   { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('EkipGorevi', EkipGoreviSchema);
