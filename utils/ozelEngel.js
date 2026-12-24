'use strict';
/** /uploads altında "_ozel" klasörüne giden her yolu (kodlanmış, büyük/küçük harf, ../ ile) statik sunumdan önce 404'e çevirir. */
module.exports = function ozelEngel(req, res, next) {
  let yol;
  try { yol = decodeURIComponent(req.path); } catch (e) { return res.status(400).end(); }
  if (yol.split(/[\/\\]/).some(s => s.toLowerCase() === '_ozel')) return res.status(404).end();
  next();
};
