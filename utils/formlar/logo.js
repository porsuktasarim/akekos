'use strict';
const fs = require('fs');
const sharp = require('sharp');
const Logo = require('../logo');
const Organization = require('../../models/Organization');

/** Filigran için AKE/birim logosu (PNG tamponu); yoksa null. Bakanlık logosu filigranda kullanılmaz. */
async function birimLogosu(orgId) {
  try {
    const z = await Logo.logoZinciri(orgId);
    if (!z.birim) return null;
    const o = await Organization.findById(z.birim._id).select('logo').lean();
    if (!(o && o.logo && o.logo.yol)) return null;
    return await sharp(await fs.promises.readFile(Logo.absPath(o.logo.yol))).png().toBuffer();   // her biçim PNG'ye çevrilir
  } catch (e) { return null; }
}
module.exports = { birimLogosu };
