const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const UAParser = require('ua-parser-js');
const { ObjectId } = require('mongodb');

/**
 * Dynamic QR-Based Customer Feedback & Reporting Module
 * - Public routes: /api/public/feedback/* (no auth, rate-limited)
 * - Protected routes: /api/feedback/* (requireAuth + requireFeedbackAccess)
 */
module.exports = function createFeedbackModule(deps) {
  const {
    DATA_DIR,
    crypto,
    qrcode,
    sharp,
    requireAuth,
    logSecurityEvent,
    readJsonFile,
    writeJsonFileAtomic,
    db
  } = deps;

  const PUBLIC_PORTAL_URL = (process.env.PUBLIC_PORTAL_URL || 'https://rbpssk.in').replace(/\/+$/, '');
  const FEEDBACK_DIR = path.join(DATA_DIR, 'feedback');
  const QR_DIR = path.join(FEEDBACK_DIR, 'qrs');
  const LOGO_DIR = path.join(FEEDBACK_DIR, 'logos');
  const FONT_PATH = path.join(__dirname, '..', 'assets', 'fonts', 'NotoSansDevanagari.ttf');
  const DEFAULT_LOGO_PATH = path.join(__dirname, '..', 'assets', 'images', 'default-rbpssk-logo.png');

  function getEffectiveLogoPath(settingsDoc) {
    if (settingsDoc?.logoPath && fs.existsSync(settingsDoc.logoPath)) {
      return settingsDoc.logoPath;
    }
    if (fs.existsSync(DEFAULT_LOGO_PATH)) {
      return DEFAULT_LOGO_PATH;
    }
    return null;
  }

  const FORMS_FALLBACK = path.join(FEEDBACK_DIR, 'forms.json');
  const RESPONSES_FALLBACK = path.join(FEEDBACK_DIR, 'responses.json');
  const SETTINGS_FALLBACK = path.join(FEEDBACK_DIR, 'settings.json');

  for (const dir of [FEEDBACK_DIR, QR_DIR, LOGO_DIR]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }

  let indexesEnsured = false;

  async function getMongo() {
    if (!db || !db.getDb) return null;
    try {
      const mongoDb = await db.getDb();
      if (mongoDb && !indexesEnsured) {
        indexesEnsured = true;
        await Promise.all([
          mongoDb.collection('feedback_forms').createIndex({ hexToken: 1 }, { unique: true }).catch(() => {}),
          mongoDb.collection('feedback_forms').createIndex({ status: 1, deletedAt: 1 }).catch(() => {}),
          mongoDb.collection('feedback_responses').createIndex({ formId: 1, submittedAt: -1 }).catch(() => {}),
          mongoDb.collection('feedback_responses').createIndex({ hexToken: 1 }).catch(() => {}),
          mongoDb.collection('feedback_responses').createIndex({ rating: 1 }).catch(() => {}),
          mongoDb.collection('feedback_responses').createIndex({ phoneNumber: 1 }).catch(() => {}),
          mongoDb.collection('feedback_responses').createIndex({ submittedAt: -1 }).catch(() => {}),
        ]);
      }
      return mongoDb;
    } catch {
      return null;
    }
  }

  function hasFeedbackAccess(user) {
    if (!user) return false;
    if (user.role === 'superadmin' || user.username === '2668') return true;
    return user.feedbackModuleAccess === true;
  }

  function requireFeedbackAccess(req, res, next) {
    if (!req.user || !hasFeedbackAccess(req.user)) {
      return res.status(403).json({ error: 'Feedback module access denied. Contact Superadmin.' });
    }
    next();
  }

  function toIdString(val) {
    return val ? String(val) : '';
  }

  function buildObjectIdQuery(id) {
    if (ObjectId.isValid(id)) {
      return { $or: [{ _id: new ObjectId(id) }, { _id: id }] };
    }
    return { _id: id };
  }

  // Storage Helpers (MongoDB primary + JSON fallback)
  async function getSettings() {
    const mongoDb = await getMongo();
    if (mongoDb) {
      let doc = await mongoDb.collection('feedback_settings').findOne({ _id: 'default' });
      if (!doc) {
        doc = {
          _id: 'default',
          organizationName: '',
          logoPath: null,
          defaultLanguage: 'mr',
          reportHeader: '',
          reportFooter: '',
          updatedAt: new Date()
        };
        await mongoDb.collection('feedback_settings').insertOne(doc).catch(() => {});
      }
      return doc;
    }
    return await readJsonFile(SETTINGS_FALLBACK, {
      _id: 'default',
      organizationName: '',
      logoPath: null,
      defaultLanguage: 'mr',
      reportHeader: '',
      reportFooter: '',
      updatedAt: new Date().toISOString()
    });
  }

  async function saveSettings(updates, userId) {
    const current = await getSettings();
    const nextDoc = {
      ...current,
      ...updates,
      _id: 'default',
      updatedBy: userId || current.updatedBy || null,
      updatedAt: new Date()
    };
    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('feedback_settings').updateOne(
        { _id: 'default' },
        { $set: nextDoc },
        { upsert: true }
      );
      return nextDoc;
    }
    await writeJsonFileAtomic(SETTINGS_FALLBACK, nextDoc);
    return nextDoc;
  }

  async function getAllForms(includeDeleted = false) {
    const mongoDb = await getMongo();
    if (mongoDb) {
      const query = includeDeleted ? {} : { deletedAt: null };
      return await mongoDb.collection('feedback_forms').find(query).sort({ createdAt: -1 }).toArray();
    }
    const list = await readJsonFile(FORMS_FALLBACK, []);
    return includeDeleted ? list : list.filter((f) => !f.deletedAt);
  }

  async function findFormById(id) {
    const mongoDb = await getMongo();
    if (mongoDb) {
      return await mongoDb.collection('feedback_forms').findOne({ ...buildObjectIdQuery(id), deletedAt: null });
    }
    const list = await readJsonFile(FORMS_FALLBACK, []);
    return list.find((f) => String(f._id) === String(id) && !f.deletedAt) || null;
  }

  async function findFormByToken(hexToken) {
    const mongoDb = await getMongo();
    if (mongoDb) {
      return await mongoDb.collection('feedback_forms').findOne({ hexToken, deletedAt: null });
    }
    const list = await readJsonFile(FORMS_FALLBACK, []);
    return list.find((f) => f.hexToken === hexToken && !f.deletedAt) || null;
  }

  async function getResponsesList(filterQuery = {}) {
    const mongoDb = await getMongo();
    if (mongoDb) {
      return await mongoDb.collection('feedback_responses').find(filterQuery).sort({ submittedAt: -1 }).toArray();
    }
    return await readJsonFile(RESPONSES_FALLBACK, []);
  }

  // Artistic Sugarcane QR Code Generation Engine (Purple/Maroon segmented sugarcane blocks, emerald leaves, ornamental cane border, circular logo medallion)
  async function generateSugarcaneQrPngForForm(hexToken, settingsDoc) {
    const publicUrl = `${PUBLIC_PORTAL_URL}/form?${hexToken}`;
    const qr = qrcode.create(publicUrl, { errorCorrectionLevel: 'H' });
    const count = qr.modules.size;
    const size = 1200;
    const margin = 125;
    const gridPx = size - margin * 2;
    const cell = gridPx / count;

    const isFinder = (r, c) =>
      (r < 7 && c < 7) ||
      (r < 7 && c >= count - 7) ||
      (r >= count - 7 && c < 7);

    const centerIdx = count / 2;
    const badgeClearRadius = count * 0.165;

    const isDark = (r, c) => {
      if (r < 0 || c < 0 || r >= count || c >= count) return false;
      if (isFinder(r, c)) return false;
      if (Math.hypot(r + 0.5 - centerIdx, c + 0.5 - centerIdx) < badgeClearRadius) return false;
      return Boolean(qr.modules.get(r, c));
    };

    const caneBlocks = [];
    const leafAccents = [];

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!isDark(r, c)) continue;

        const x = margin + c * cell;
        const y = margin + r * cell;
        const hasRight = isDark(r, c + 1);
        const hasDown = isDark(r + 1, c);
        const hasLeft = isDark(r, c - 1);
        const hasUp = isDark(r - 1, c);

        const hash = (r * 31 + c * 17) % 29;
        const sizeJitter = ((r * 13 + c * 7) % 5) * 0.025; // subtle irregular cane block sizing
        const padX = cell * (0.04 + sizeJitter * 0.5);
        const padY = cell * (0.04 + ((r * 7 + c * 11) % 4) * 0.02);
        const w = cell - padX * 2;
        const h = cell - padY * 2;
        const bx = x + padX;
        const by = y + padY;

        // Crisp segmented purple-maroon sugarcane cane block
        caneBlocks.push(
          `<rect x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${(cell * 0.14).toFixed(2)}" fill="#5d2341" stroke="#2d0f1e" stroke-width="${(cell * 0.07).toFixed(2)}"/>` +
          `<rect x="${(bx + w * 0.14).toFixed(2)}" y="${(by + h * 0.14).toFixed(2)}" width="${(w * 0.22).toFixed(2)}" height="${(h * 0.72).toFixed(2)}" rx="${(cell * 0.06).toFixed(2)}" fill="#8d4368" opacity="0.55"/>`
        );

        // Horizontal or vertical golden-tan cane node joint between adjacent dark modules
        if (hasRight) {
          caneBlocks.push(
            `<rect x="${(x + cell - cell * 0.1).toFixed(2)}" y="${(by + h * 0.06).toFixed(2)}" width="${(cell * 0.2).toFixed(2)}" height="${(h * 0.88).toFixed(2)}" rx="${(cell * 0.04).toFixed(2)}" fill="#d8b98a" stroke="#2d0f1e" stroke-width="${(cell * 0.04).toFixed(2)}"/>`
          );
        }
        if (hasDown && !hasRight) {
          caneBlocks.push(
            `<rect x="${(bx + w * 0.06).toFixed(2)}" y="${(y + cell - cell * 0.1).toFixed(2)}" width="${(w * 0.88).toFixed(2)}" height="${(cell * 0.2).toFixed(2)}" rx="${(cell * 0.04).toFixed(2)}" fill="#d8b98a" stroke="#2d0f1e" stroke-width="${(cell * 0.04).toFixed(2)}"/>`
          );
        }

        // Irregular fresh emerald green cane leaves sprouting from module edges
        const leafScale = 0.85 + ((r * 19 + c * 23) % 7) * 0.14;
        if (hash === 5 && !hasUp && !hasRight) {
          leafAccents.push(
            `<path d="M${(x + cell * 0.7).toFixed(1)} ${(y + cell * 0.2).toFixed(1)} Q${(x + cell * (1.1 * leafScale)).toFixed(1)} ${(y - cell * (0.35 * leafScale)).toFixed(1)} ${(x + cell * (1.5 * leafScale)).toFixed(1)} ${(y - cell * (0.55 * leafScale)).toFixed(1)} Q${(x + cell * 0.95).toFixed(1)} ${(y - cell * 0.05).toFixed(1)} ${(x + cell * 0.7).toFixed(1)} ${(y + cell * 0.2).toFixed(1)} Z" fill="#65a30d" stroke="#1e3a1e" stroke-width="1.2"/>` +
            `<path d="M${(x + cell * 0.55).toFixed(1)} ${(y + cell * 0.18).toFixed(1)} Q${(x + cell * 0.5).toFixed(1)} ${(y - cell * (0.45 * leafScale)).toFixed(1)} ${(x + cell * (0.85 * leafScale)).toFixed(1)} ${(y - cell * (0.8 * leafScale)).toFixed(1)} Q${(x + cell * 0.4).toFixed(1)} ${(y - cell * 0.25).toFixed(1)} ${(x + cell * 0.55).toFixed(1)} ${(y + cell * 0.18).toFixed(1)} Z" fill="#84cc16" stroke="#1e3a1e" stroke-width="1.2"/>`
          );
        } else if (hash === 17 && !hasUp && !hasLeft) {
          leafAccents.push(
            `<path d="M${(x + cell * 0.25).toFixed(1)} ${(y + cell * 0.2).toFixed(1)} Q${(x - cell * (0.3 * leafScale)).toFixed(1)} ${(y - cell * (0.38 * leafScale)).toFixed(1)} ${(x - cell * (0.65 * leafScale)).toFixed(1)} ${(y - cell * (0.52 * leafScale)).toFixed(1)} Q${(x - cell * 0.05).toFixed(1)} ${(y - cell * 0.05).toFixed(1)} ${(x + cell * 0.25).toFixed(1)} ${(y + cell * 0.2).toFixed(1)} Z" fill="#4d7c0f" stroke="#1e3a1e" stroke-width="1.2"/>`
          );
        } else if (hash === 11 && !hasDown && !hasRight) {
          leafAccents.push(
            `<path d="M${(x + cell * 0.72).toFixed(1)} ${(y + cell * 0.78).toFixed(1)} Q${(x + cell * (1.25 * leafScale)).toFixed(1)} ${(y + cell * (1.15 * leafScale)).toFixed(1)} ${(x + cell * (1.4 * leafScale)).toFixed(1)} ${(y + cell * (1.45 * leafScale)).toFixed(1)} Q${(x + cell * 0.9).toFixed(1)} ${(y + cell * 0.95).toFixed(1)} ${(x + cell * 0.72).toFixed(1)} ${(y + cell * 0.78).toFixed(1)} Z" fill="#84cc16" stroke="#1e3a1e" stroke-width="1.2"/>`
          );
        }
      }
    }

    // 3 Corner Finder Patterns: Thick curved purple sugarcane outer frame, green leaves at corners, deep forest-green inner square
    const purpleFinder = (ox, oy) => {
      const w7 = cell * 7;
      const w3 = cell * 3;
      const thick = cell * 0.92;
      const leafCluster = (lx, ly, rot) => `
        <g transform="translate(${lx.toFixed(1)}, ${ly.toFixed(1)}) rotate(${rot})">
          <path d="M0 0 Q-14 -24 -4 -42 Q6 -20 0 0 Z" fill="#65a30d" stroke="#1e3a1e" stroke-width="1.8"/>
          <path d="M0 0 Q14 -22 24 -36 Q12 -14 0 0 Z" fill="#84cc16" stroke="#1e3a1e" stroke-width="1.8"/>
          <path d="M0 0 Q-22 -8 -36 -18 Q-14 -4 0 0 Z" fill="#4d7c0f" stroke="#1e3a1e" stroke-width="1.8"/>
        </g>
      `;
      return `
        <g>
          <rect x="${(ox + thick * 0.45).toFixed(1)}" y="${(oy + thick * 0.45).toFixed(1)}" width="${(w7 - thick * 0.9).toFixed(1)}" height="${(w7 - thick * 0.9).toFixed(1)}" rx="${(cell * 1.15).toFixed(1)}" fill="none" stroke="#5d2341" stroke-width="${thick.toFixed(1)}"/>
          <rect x="${(ox + thick * 0.45).toFixed(1)}" y="${(oy + thick * 0.45).toFixed(1)}" width="${(w7 - thick * 0.9).toFixed(1)}" height="${(w7 - thick * 0.9).toFixed(1)}" rx="${(cell * 1.15).toFixed(1)}" fill="none" stroke="#2d0f1e" stroke-width="2.5"/>
          <!-- Golden cane node rings on finder frame -->
          <rect x="${(ox + w7 * 0.46).toFixed(1)}" y="${(oy - 1).toFixed(1)}" width="${(cell * 0.55).toFixed(1)}" height="${(thick + 2).toFixed(1)}" rx="3" fill="#d8b98a" stroke="#2d0f1e" stroke-width="1.5"/>
          <rect x="${(ox + w7 * 0.46).toFixed(1)}" y="${(oy + w7 - thick - 1).toFixed(1)}" width="${(cell * 0.55).toFixed(1)}" height="${(thick + 2).toFixed(1)}" rx="3" fill="#d8b98a" stroke="#2d0f1e" stroke-width="1.5"/>
          <rect x="${(ox - 1).toFixed(1)}" y="${(oy + w7 * 0.46).toFixed(1)}" width="${(thick + 2).toFixed(1)}" height="${(cell * 0.55).toFixed(1)}" rx="3" fill="#d8b98a" stroke="#2d0f1e" stroke-width="1.5"/>
          <rect x="${(ox + w7 - thick - 1).toFixed(1)}" y="${(oy + w7 * 0.46).toFixed(1)}" width="${(thick + 2).toFixed(1)}" height="${(cell * 0.55).toFixed(1)}" rx="3" fill="#d8b98a" stroke="#2d0f1e" stroke-width="1.5"/>
          <!-- Deep forest-green inner solid square -->
          <rect x="${(ox + cell * 2).toFixed(1)}" y="${(oy + cell * 2).toFixed(1)}" width="${w3.toFixed(1)}" height="${w3.toFixed(1)}" rx="${(cell * 0.25).toFixed(1)}" fill="#1b4332" stroke="#0f291e" stroke-width="2"/>
          <!-- Fresh green sugarcane leaves tied at finder corners -->
          ${leafCluster(ox + cell * 0.6, oy + cell * 0.6, -40)}
          ${leafCluster(ox + w7 - cell * 0.6, oy + cell * 0.6, 40)}
          ${leafCluster(ox + cell * 0.6, oy + w7 - cell * 0.6, -135)}
          ${leafCluster(ox + w7 - cell * 0.6, oy + w7 - cell * 0.6, 135)}
        </g>
      `;
    };

    const fTL = purpleFinder(margin, margin);
    const fTR = purpleFinder(margin + (count - 7) * cell, margin);
    const fBL = purpleFinder(margin, margin + (count - 7) * cell);

    // Ornamental Border: Irregular-height & irregular-thickness segmented purple sugarcane stalks + varied sprouting leaves
    const borderStalks = [];
    const segLengths = [54, 78, 62, 88, 50, 74, 82, 58, 90, 66];
    const thicknesses = [14, 19, 16, 21, 15, 18, 20, 16];
    const bPad = 48;

    const drawIrregularBorderLeaf = (lx, ly, angle, scale, color) =>
      `<g transform="translate(${lx}, ${ly}) rotate(${angle}) scale(${scale})">` +
      `<path d="M0 0 Q-12 -32 -4 -58 Q10 -26 0 0 Z" fill="${color}" stroke="#1e3a1e" stroke-width="1.6"/>` +
      `<path d="M0 0 Q14 -24 28 -44 Q12 -14 0 0 Z" fill="#84cc16" stroke="#1e3a1e" stroke-width="1.5"/>` +
      `</g>`;

    // Top & Bottom horizontal irregular stalks
    let xPos = bPad + 30;
    let idx = 0;
    while (xPos < size - bPad - 55) {
      const segW = segLengths[idx % segLengths.length];
      const thTop = thicknesses[idx % thicknesses.length];
      const thBot = thicknesses[(idx + 3) % thicknesses.length];
      const yOffTop = ((idx % 3) - 1) * 2.5;
      const yOffBot = (((idx + 1) % 3) - 1) * 2.5;
      const actualW = Math.min(segW - 5, size - bPad - 45 - xPos);
      if (actualW > 18) {
        borderStalks.push(
          `<rect x="${xPos}" y="${bPad - thTop / 2 + yOffTop}" width="${actualW}" height="${thTop}" rx="6" fill="#632645" stroke="#2d0f1e" stroke-width="2"/>` +
          `<rect x="${xPos + actualW - 3}" y="${bPad - thTop / 2 - 1 + yOffTop}" width="7" height="${thTop + 2}" rx="2" fill="#d8b98a" stroke="#2d0f1e" stroke-width="1.5"/>` +
          `<rect x="${xPos}" y="${size - bPad - thBot / 2 + yOffBot}" width="${actualW}" height="${thBot}" rx="6" fill="#5d2341" stroke="#2d0f1e" stroke-width="2"/>` +
          `<rect x="${xPos + actualW - 3}" y="${size - bPad - thBot / 2 - 1 + yOffBot}" width="7" height="${thBot + 2}" rx="2" fill="#d8b98a" stroke="#2d0f1e" stroke-width="1.5"/>`
        );
        if (idx % 2 === 0) {
          borderStalks.push(drawIrregularBorderLeaf(xPos + actualW, bPad + yOffTop, (idx % 2 === 0 ? -25 : 25), 0.75 + (idx % 3) * 0.2, '#65a30d'));
          borderStalks.push(drawIrregularBorderLeaf(xPos + actualW, size - bPad + yOffBot, (idx % 2 === 0 ? 155 : -155), 0.7 + (idx % 3) * 0.22, '#4d7c0f'));
        }
      }
      xPos += segW;
      idx++;
    }

    // Left & Right vertical irregular stalks (varying heights & node joints)
    let yPos = bPad + 30;
    idx = 0;
    while (yPos < size - bPad - 55) {
      const segH = segLengths[(idx + 2) % segLengths.length];
      const thL = thicknesses[(idx + 1) % thicknesses.length];
      const thR = thicknesses[(idx + 4) % thicknesses.length];
      const xOffL = ((idx % 3) - 1) * 3;
      const xOffR = (((idx + 2) % 3) - 1) * 3;
      const actualH = Math.min(segH - 5, size - bPad - 45 - yPos);
      if (actualH > 18) {
        borderStalks.push(
          `<rect x="${bPad - thL / 2 + xOffL}" y="${yPos}" width="${thL}" height="${actualH}" rx="6" fill="#632645" stroke="#2d0f1e" stroke-width="2"/>` +
          `<rect x="${bPad - thL / 2 - 1 + xOffL}" y="${yPos + actualH - 3}" width="${thL + 2}" height="7" rx="2" fill="#d8b98a" stroke="#2d0f1e" stroke-width="1.5"/>` +
          `<rect x="${size - bPad - thR / 2 + xOffR}" y="${yPos}" width="${thR}" height="${actualH}" rx="6" fill="#5d2341" stroke="#2d0f1e" stroke-width="2"/>` +
          `<rect x="${size - bPad - thR / 2 - 1 + xOffR}" y="${yPos + actualH - 3}" width="${thR + 2}" height="7" rx="2" fill="#d8b98a" stroke="#2d0f1e" stroke-width="1.5"/>`
        );
        if (idx % 2 === 1) {
          borderStalks.push(drawIrregularBorderLeaf(bPad + xOffL, yPos + actualH, -55 - (idx % 3) * 12, 0.8 + (idx % 3) * 0.25, '#65a30d'));
          borderStalks.push(drawIrregularBorderLeaf(size - bPad + xOffR, yPos + actualH, 55 + (idx % 3) * 12, 0.8 + (idx % 3) * 0.25, '#4d7c0f'));
        }
      }
      yPos += segH;
      idx++;
    }

    // Secondary shorter irregular-height sugarcane stalks along left & right edges
    borderStalks.push(
      `<rect x="20" y="${size * 0.56}" width="13" height="${size * 0.36}" rx="5" fill="#783357" stroke="#2d0f1e" stroke-width="2"/>` +
      `<rect x="${size - 33}" y="${size * 0.42}" width="14" height="${size * 0.5}" rx="5" fill="#783357" stroke="#2d0f1e" stroke-width="2"/>` +
      drawIrregularBorderLeaf(26, size * 0.56, -20, 1.1, '#84cc16') +
      drawIrregularBorderLeaf(size - 26, size * 0.42, 22, 1.15, '#65a30d')
    );

    // Lush leafy tops at top-left and top-right corners + sliced cane rounds at bottom corners
    const cornerFoliage = `
      <g>
        <!-- Top-left leafy sugarcane crown -->
        <path d="M52 60 Q18 15 8 4 Q32 22 52 60 Z" fill="#65a30d" stroke="#1e3a1e" stroke-width="2"/>
        <path d="M52 60 Q56 12 72 2 Q62 32 52 60 Z" fill="#84cc16" stroke="#1e3a1e" stroke-width="2"/>
        <path d="M52 60 Q92 22 135 28 Q90 42 52 60 Z" fill="#4d7c0f" stroke="#1e3a1e" stroke-width="2"/>
        <path d="M52 60 Q14 70 8 118 Q28 84 52 60 Z" fill="#4d7c0f" stroke="#1e3a1e" stroke-width="2"/>
        <!-- Top-right leafy sugarcane crown -->
        <path d="M${size - 52} 60 Q${size - 18} 15 ${size - 8} 4 Q${size - 32} 22 ${size - 52} 60 Z" fill="#65a30d" stroke="#1e3a1e" stroke-width="2"/>
        <path d="M${size - 52} 60 Q${size - 56} 12 ${size - 72} 2 Q${size - 62} 32 ${size - 52} 60 Z" fill="#84cc16" stroke="#1e3a1e" stroke-width="2"/>
        <path d="M${size - 52} 60 Q${size - 92} 22 ${size - 135} 28 Q${size - 90} 42 ${size - 52} 60 Z" fill="#4d7c0f" stroke="#1e3a1e" stroke-width="2"/>
        <path d="M${size - 52} 60 Q${size - 14} 70 ${size - 8} 118 Q${size - 28} 84 ${size - 52} 60 Z" fill="#4d7c0f" stroke="#1e3a1e" stroke-width="2"/>
        <!-- Bottom-left sliced sugarcane round & leaves -->
        <path d="M52 ${size - 52} Q22 ${size - 95} 18 ${size - 125} Q40 ${size - 90} 52 ${size - 52} Z" fill="#65a30d" stroke="#1e3a1e" stroke-width="2"/>
        <ellipse cx="64" cy="${size - 48}" rx="18" ry="12" fill="#f3e5ab" stroke="#5d2341" stroke-width="4"/>
        <ellipse cx="92" cy="${size - 38}" rx="16" ry="10" fill="#f3e5ab" stroke="#5d2341" stroke-width="4"/>
        <!-- Bottom-right sliced sugarcane round & leaves -->
        <path d="M${size - 52} ${size - 52} Q${size - 22} ${size - 95} ${size - 18} ${size - 125} Q${size - 40} ${size - 90} ${size - 52} ${size - 52} Z" fill="#65a30d" stroke="#1e3a1e" stroke-width="2"/>
        <ellipse cx="${size - 64}" cy="${size - 48}" rx="18" ry="12" fill="#f3e5ab" stroke="#5d2341" stroke-width="4"/>
        <ellipse cx="${size - 92}" cy="${size - 38}" rx="16" ry="10" fill="#f3e5ab" stroke="#5d2341" stroke-width="4"/>
      </g>
    `;

    // Center Circular White Medallion framed by two symmetrical curved sugarcane stalks & green leaves
    const cx = size / 2;
    const cy = size / 2;
    const badgeR = gridPx * 0.148;

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <rect width="${size}" height="${size}" fill="#f9f6ee"/>
        ${borderStalks.join('\n')}
        ${cornerFoliage}
        ${fTL}
        ${fTR}
        ${fBL}
        ${caneBlocks.join('\n')}
        ${leafAccents.join('\n')}
        <!-- Center Circular Medallion -->
        <g>
          <circle cx="${cx}" cy="${cy}" r="${badgeR + 6}" fill="#f9f6ee"/>
          <circle cx="${cx}" cy="${cy}" r="${badgeR}" fill="#ffffff" stroke="#1b4332" stroke-width="5"/>
          <!-- Symmetrical curved sugarcane stalks & lush green leaves inside left/right of medallion -->
          <path d="M ${cx - badgeR + 22} ${cy + badgeR * 0.62} Q ${cx - badgeR + 6} ${cy} ${cx - badgeR + 24} ${cy - badgeR * 0.56}" fill="none" stroke="#5d2341" stroke-width="9" stroke-linecap="round"/>
          <path d="M ${cx + badgeR - 22} ${cy + badgeR * 0.62} Q ${cx + badgeR - 6} ${cy} ${cx + badgeR - 24} ${cy - badgeR * 0.56}" fill="none" stroke="#5d2341" stroke-width="9" stroke-linecap="round"/>
          <path d="M ${cx - badgeR + 18} ${cy - badgeR * 0.25} Q ${cx - badgeR - 4} ${cy - badgeR * 0.55} ${cx - badgeR + 22} ${cy - badgeR * 0.78}" fill="none" stroke="#65a30d" stroke-width="5.5" stroke-linecap="round"/>
          <path d="M ${cx + badgeR - 18} ${cy - badgeR * 0.25} Q ${cx + badgeR + 4} ${cy - badgeR * 0.55} ${cx + badgeR - 22} ${cy - badgeR * 0.78}" fill="none" stroke="#65a30d" stroke-width="5.5" stroke-linecap="round"/>
        </g>
      </svg>
    `;

    const outPath = path.join(QR_DIR, `qr_sugarcane_${hexToken}.png`);
    const basePng = await sharp(Buffer.from(svg)).png().toBuffer();
    const logoPath = getEffectiveLogoPath(settingsDoc);

    if (logoPath && fs.existsSync(logoPath)) {
      try {
        const logoSize = Math.round(badgeR * 1.32);
        const logoBuf = await sharp(logoPath)
          .resize(logoSize, logoSize, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
          .png()
          .toBuffer();

        await sharp(basePng)
          .composite([{ input: logoBuf, gravity: 'center' }])
          .png()
          .toFile(outPath);
        return outPath;
      } catch (err) {
        console.warn('[FEEDBACK SUGARCANE QR] Logo composite failed:', err.message);
      }
    }

    await fs.promises.writeFile(outPath, basePng);
    return outPath;
  }

  // QR Code Generation Engine (with optional centered logo)
  async function generateQrPngForForm(hexToken, settingsDoc) {
    const publicUrl = `${PUBLIC_PORTAL_URL}/form?${hexToken}`;
    const qrSize = 600;
    const qrBuffer = await qrcode.toBuffer(publicUrl, {
      errorCorrectionLevel: 'H',
      width: qrSize,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' }
    });

    const outPath = path.join(QR_DIR, `qr_${hexToken}.png`);
    const logoPath = getEffectiveLogoPath(settingsDoc);

    if (logoPath && fs.existsSync(logoPath)) {
      try {
        const logoBoxSize = Math.round(qrSize * 0.18); // ~108px
        const pad = 10;
        const bgSize = logoBoxSize + pad * 2;

        const resizedLogo = await sharp(logoPath)
          .resize(logoBoxSize, logoBoxSize, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
          .png()
          .toBuffer();

        const whiteBg = await sharp({
          create: {
            width: bgSize,
            height: bgSize,
            channels: 4,
            background: { r: 255, g: 255, b: 255, alpha: 1 }
          }
        }).png().toBuffer();

        const logoWithBg = await sharp(whiteBg)
          .composite([{ input: resizedLogo, gravity: 'center' }])
          .png()
          .toBuffer();

        await sharp(qrBuffer)
          .composite([{ input: logoWithBg, gravity: 'center' }])
          .png()
          .toFile(outPath);

        return outPath;
      } catch (err) {
        console.warn('[FEEDBACK QR] Logo composite failed, falling back to plain QR:', err.message);
      }
    }

    await fs.promises.writeFile(outPath, qrBuffer);
    return outPath;
  }

  async function regenerateAllActiveQrs(settingsDoc) {
    const forms = await getAllForms(false);
    for (const f of forms) {
      if (f.status === 'active') {
        await generateQrPngForForm(f.hexToken, settingsDoc).catch(() => {});
      }
    }
  }

  function extractClientMeta(req, language = 'mr') {
    const xff = req.headers['x-forwarded-for'];
    const ipAddress = xff
      ? String(xff).split(',')[0].trim()
      : (req.ip || req.socket?.remoteAddress || 'unknown');
    const uaString = req.get('user-agent') || '';
    const parser = new UAParser(uaString);
    const res = parser.getResult();
    const browser = [res.browser?.name, res.browser?.major].filter(Boolean).join(' ') || 'Unknown';
    const os = [res.os?.name, res.os?.version].filter(Boolean).join(' ') || 'Unknown';
    const deviceType = res.device?.type
      ? res.device.type.charAt(0).toUpperCase() + res.device.type.slice(1)
      : 'Desktop';

    return {
      ipAddress,
      browser,
      os,
      device: deviceType,
      userAgent: uaString,
      language: language === 'en' ? 'en' : 'mr'
    };
  }

  function normalizeIndianMobile(raw) {
    const digits = String(raw || '').replace(/[\s\-()]/g, '').replace(/^\+?91/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) return null;
    return digits;
  }

  // Filter & sort responses in memory/DB consistently
  async function queryFilteredResponses(queryParams) {
    const { formId, startDate, endDate, rating, search, sortBy = 'submittedAt', sortDir = 'desc' } = queryParams;
    const forms = await getAllForms(true);
    const formMap = new Map(forms.map((f) => [toIdString(f._id), f]));

    let rows = await getResponsesList({});
    if (formId && formId !== 'all') {
      rows = rows.filter((r) => toIdString(r.formId) === String(formId));
    }
    if (startDate) {
      const startMs = new Date(`${startDate}T00:00:00.000Z`).getTime();
      if (!Number.isNaN(startMs)) {
        rows = rows.filter((r) => new Date(r.submittedAt).getTime() >= startMs);
      }
    }
    if (endDate) {
      const endMs = new Date(`${endDate}T23:59:59.999Z`).getTime();
      if (!Number.isNaN(endMs)) {
        rows = rows.filter((r) => new Date(r.submittedAt).getTime() <= endMs);
      }
    }
    if (rating && rating !== 'all') {
      const rNum = Number(rating);
      if (rNum >= 1 && rNum <= 5) {
        rows = rows.filter((r) => Number(r.rating) === rNum);
      }
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      rows = rows.filter((r) =>
        String(r.customerName || '').toLowerCase().includes(q) ||
        String(r.phoneNumber || '').toLowerCase().includes(q)
      );
    }

    const dir = sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (sortBy === 'rating') return (Number(a.rating) - Number(b.rating)) * dir;
      return (new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()) * dir;
    });

    return rows.map((r) => ({
      ...r,
      _id: toIdString(r._id),
      formId: toIdString(r.formId),
      formTitle: formMap.get(toIdString(r.formId))?.title || 'Deleted Form'
    }));
  }

  function computeSummaryStats(rows) {
    const total = rows.length;
    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const r of rows) {
      const rt = Math.min(5, Math.max(1, Number(r.rating) || 1));
      dist[rt]++;
      sum += rt;
    }
    const avgRating = total > 0 ? Number((sum / total).toFixed(2)) : 0;
    const positiveCount = dist[4] + dist[5];
    const neutralCount = dist[3];
    const negativeCount = dist[1] + dist[2];
    return {
      totalResponses: total,
      avgRating,
      fiveStarCount: dist[5],
      oneStarCount: dist[1],
      ratingDistribution: dist,
      sentimentSplit: { positive: positiveCount, neutral: neutralCount, negative: negativeCount }
    };
  }

  // ==========================================
  // 1. PUBLIC ROUTER (/api/public/feedback)
  // ==========================================
  const publicRouter = express.Router();

  const publicSubmitLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many feedback submissions from this IP. Please try again later.' }
  });

  publicRouter.get('/logo/image', async (req, res) => {
    const settings = await getSettings();
    const effectiveLogo = getEffectiveLogoPath(settings);
    if (!effectiveLogo) {
      return res.status(404).end();
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.sendFile(path.resolve(effectiveLogo));
  });

  publicRouter.get('/:hexToken', async (req, res) => {
    const hexToken = String(req.params.hexToken || '').trim().toLowerCase();
    if (!/^[a-f0-9]{8,64}$/.test(hexToken)) {
      return res.status(404).json({ error: 'Invalid feedback form link.', errorMr: 'अवैध अभिप्राय फॉर्म लिंक.' });
    }
    const form = await findFormByToken(hexToken);
    if (!form) {
      return res.status(404).json({ error: 'Feedback form not found.', errorMr: 'अभिप्राय फॉर्म आढळला नाही.' });
    }
    if (form.status !== 'active') {
      return res.status(410).json({ error: 'This feedback form is currently inactive.', errorMr: 'हा अभिप्राय फॉर्म सध्या बंद आहे.' });
    }
    const settings = await getSettings();
    const effectiveLogo = getEffectiveLogoPath(settings);
    res.json({
      title: form.title,
      hexToken: form.hexToken,
      organizationName: settings.organizationName || '',
      hasLogo: Boolean(effectiveLogo),
      logoUrl: effectiveLogo ? '/api/public/feedback/logo/image' : null,
      defaultLanguage: settings.defaultLanguage || 'mr'
    });
  });

  publicRouter.post('/:hexToken/submit', publicSubmitLimiter, async (req, res) => {
    const hexToken = String(req.params.hexToken || '').trim().toLowerCase();
    if (!/^[a-f0-9]{8,64}$/.test(hexToken)) {
      return res.status(404).json({ error: 'Invalid feedback form link.' });
    }
    const form = await findFormByToken(hexToken);
    if (!form || form.status !== 'active') {
      return res.status(410).json({ error: 'This feedback form is inactive or unavailable.' });
    }

    const { customerName, phoneNumber, rating, note, language } = req.body || {};
    const cleanName = String(customerName || '').trim();
    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ error: 'Customer name is required.' });
    }

    const validMobile = normalizeIndianMobile(phoneNumber);
    if (!validMobile) {
      return res.status(400).json({ error: 'Valid 10-digit Indian mobile number is required.' });
    }

    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'Star rating between 1 and 5 is required.' });
    }

    const cleanNote = note !== undefined && note !== null && String(note).trim() !== ''
      ? String(note).trim().slice(0, 2000)
      : null;

    const meta = extractClientMeta(req, language);
    const doc = {
      formId: form._id,
      hexToken: form.hexToken,
      customerName: cleanName.slice(0, 120),
      phoneNumber: validMobile,
      rating: numRating,
      note: cleanNote,
      meta,
      submittedAt: new Date()
    };

    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('feedback_responses').insertOne(doc);
    } else {
      const list = await readJsonFile(RESPONSES_FALLBACK, []);
      list.unshift({ _id: `resp-${crypto.randomBytes(6).toString('hex')}`, ...doc, submittedAt: doc.submittedAt.toISOString() });
      await writeJsonFileAtomic(RESPONSES_FALLBACK, list);
    }

    res.status(201).json({
      success: true,
      messageMr: 'आपला अभिप्राय यशस्वीरीत्या नोंदवला गेला. धन्यवाद!',
      messageEn: 'Your feedback has been submitted successfully. Thank you!'
    });
  });

  // ==========================================
  // 2. PROTECTED ADMIN / DELEGATED ROUTER (/api/feedback)
  // ==========================================
  const protectedRouter = express.Router();
  protectedRouter.use(requireAuth, requireFeedbackAccess);

  const logoUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
      if (!allowed.includes(file.mimetype?.toLowerCase())) {
        return cb(new Error('Only PNG, JPG, and WebP images up to 2MB are allowed.'));
      }
      cb(null, true);
    }
  });

  // Dashboard KPIs & Charts
  protectedRouter.get('/dashboard', async (req, res) => {
    const forms = await getAllForms(false);
    const allResponses = await queryFilteredResponses({});
    const stats = computeSummaryStats(allResponses);

    // Daily trend (last 14 days)
    const dailyMap = new Map();
    const monthlyMap = new Map();
    const formCountMap = new Map();

    for (const r of allResponses) {
      const d = new Date(r.submittedAt);
      const dayKey = d.toISOString().slice(0, 10);
      const monthKey = d.toISOString().slice(0, 7);
      dailyMap.set(dayKey, (dailyMap.get(dayKey) || 0) + 1);
      monthlyMap.set(monthKey, (monthlyMap.get(monthKey) || 0) + 1);
      const fTitle = r.formTitle || 'Unknown';
      formCountMap.set(fTitle, (formCountMap.get(fTitle) || 0) + 1);
    }

    const dailyTrend = Array.from(dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([date, count]) => ({ date, count }));

    const monthlyTrend = Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([month, count]) => ({ month, count }));

    const formComparison = Array.from(formCountMap.entries()).map(([title, count]) => ({ title, count }));

    res.json({
      kpis: {
        totalForms: forms.length,
        activeForms: forms.filter((f) => f.status === 'active').length,
        inactiveForms: forms.filter((f) => f.status !== 'active').length,
        totalQrCodes: forms.length,
        ...stats
      },
      charts: {
        ratingDistribution: stats.ratingDistribution,
        sentimentSplit: stats.sentimentSplit,
        dailyTrend,
        monthlyTrend,
        formComparison
      }
    });
  });

  // Forms CRUD
  protectedRouter.get('/forms', async (req, res) => {
    const forms = await getAllForms(false);
    const responses = await getResponsesList({});
    const counts = new Map();
    for (const r of responses) {
      const fid = toIdString(r.formId);
      counts.set(fid, (counts.get(fid) || 0) + 1);
    }

    res.json({
      forms: forms.map((f) => ({
        ...f,
        _id: toIdString(f._id),
        publicUrl: `${PUBLIC_PORTAL_URL}/form?${f.hexToken}`,
        responseCount: counts.get(toIdString(f._id)) || 0
      }))
    });
  });

  protectedRouter.post('/forms', async (req, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title || title.length < 2) {
      return res.status(400).json({ error: 'Form title is required.' });
    }

    const hexToken = crypto.randomBytes(8).toString('hex');
    const settings = await getSettings();
    const qrImagePath = await generateQrPngForForm(hexToken, settings);

    const now = new Date();
    const doc = {
      title,
      hexToken,
      status: 'active',
      qrImagePath,
      createdBy: req.user.id,
      deletedAt: null,
      createdAt: now,
      updatedAt: now
    };

    const mongoDb = await getMongo();
    if (mongoDb) {
      const ins = await mongoDb.collection('feedback_forms').insertOne(doc);
      doc._id = ins.insertedId;
    } else {
      doc._id = `form-${crypto.randomBytes(6).toString('hex')}`;
      const list = await readJsonFile(FORMS_FALLBACK, []);
      list.unshift(doc);
      await writeJsonFileAtomic(FORMS_FALLBACK, list);
    }

    await logSecurityEvent({
      eventType: 'FEEDBACK_FORM_CREATED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { title, hexToken }
    }).catch(() => {});

    res.status(201).json({
      success: true,
      form: {
        ...doc,
        _id: toIdString(doc._id),
        publicUrl: `${PUBLIC_PORTAL_URL}/form?${doc.hexToken}`,
        responseCount: 0
      }
    });
  });

  protectedRouter.put('/forms/:id', async (req, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title || title.length < 2) return res.status(400).json({ error: 'Form title is required.' });

    const existing = await findFormById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Form not found.' });

    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('feedback_forms').updateOne(
        buildObjectIdQuery(req.params.id),
        { $set: { title, updatedAt: new Date() } }
      );
    } else {
      const list = await readJsonFile(FORMS_FALLBACK, []);
      const idx = list.findIndex((f) => String(f._id) === String(req.params.id));
      if (idx >= 0) {
        list[idx].title = title;
        list[idx].updatedAt = new Date().toISOString();
        await writeJsonFileAtomic(FORMS_FALLBACK, list);
      }
    }

    await logSecurityEvent({
      eventType: 'FEEDBACK_FORM_UPDATED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { formId: req.params.id, title }
    }).catch(() => {});

    res.json({ success: true });
  });

  protectedRouter.patch('/forms/:id/status', async (req, res) => {
    const status = req.body?.status === 'inactive' ? 'inactive' : 'active';
    const existing = await findFormById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Form not found.' });

    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('feedback_forms').updateOne(
        buildObjectIdQuery(req.params.id),
        { $set: { status, updatedAt: new Date() } }
      );
    } else {
      const list = await readJsonFile(FORMS_FALLBACK, []);
      const idx = list.findIndex((f) => String(f._id) === String(req.params.id));
      if (idx >= 0) {
        list[idx].status = status;
        list[idx].updatedAt = new Date().toISOString();
        await writeJsonFileAtomic(FORMS_FALLBACK, list);
      }
    }
    res.json({ success: true, status });
  });

  protectedRouter.delete('/forms/:id', async (req, res) => {
    const existing = await findFormById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Form not found.' });

    const now = new Date();
    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('feedback_forms').updateOne(
        buildObjectIdQuery(req.params.id),
        { $set: { deletedAt: now, status: 'inactive', updatedAt: now } }
      );
    } else {
      const list = await readJsonFile(FORMS_FALLBACK, []);
      const idx = list.findIndex((f) => String(f._id) === String(req.params.id));
      if (idx >= 0) {
        list[idx].deletedAt = now.toISOString();
        list[idx].status = 'inactive';
        await writeJsonFileAtomic(FORMS_FALLBACK, list);
      }
    }

    await logSecurityEvent({
      eventType: 'FEEDBACK_FORM_DELETED',
      severity: 'WARN',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { formId: req.params.id, title: existing.title }
    }).catch(() => {});

    res.json({ success: true });
  });

  // QR Image Preview, PNG Download, Printable Poster PDF (supports ?style=classic|sugarcane)
  protectedRouter.get('/forms/:id/qr', async (req, res) => {
    const form = await findFormById(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found.' });
    const settings = await getSettings();
    const qrPath = req.query.style === 'sugarcane'
      ? await generateSugarcaneQrPngForForm(form.hexToken, settings)
      : await generateQrPngForForm(form.hexToken, settings);
    res.sendFile(path.resolve(qrPath));
  });

  protectedRouter.get('/forms/:id/qr/download', async (req, res) => {
    const form = await findFormById(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found.' });
    const settings = await getSettings();
    const isSugarcane = req.query.style === 'sugarcane';
    const qrPath = isSugarcane
      ? await generateSugarcaneQrPngForForm(form.hexToken, settings)
      : await generateQrPngForForm(form.hexToken, settings);
    res.download(path.resolve(qrPath), `qr-${isSugarcane ? 'sugarcane-' : ''}${form.hexToken}.png`);
  });

  protectedRouter.get('/forms/:id/qr/pdf', async (req, res) => {
    const form = await findFormById(req.params.id);
    if (!form) return res.status(404).json({ error: 'Form not found.' });
    const settings = await getSettings();
    const isSugarcane = req.query.style === 'sugarcane';
    const qrPath = isSugarcane
      ? await generateSugarcaneQrPngForForm(form.hexToken, settings)
      : await generateQrPngForForm(form.hexToken, settings);

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="qr-poster-${form.hexToken}.pdf"`);
    doc.pipe(res);

    if (fs.existsSync(FONT_PATH)) {
      doc.font(FONT_PATH);
    }

    const posterLogo = getEffectiveLogoPath(settings);
    if (posterLogo) {
      try {
        doc.image(posterLogo, (doc.page.width - 70) / 2, 45, { fit: [70, 70] });
        doc.moveDown(4.5);
      } catch {}
    }

    if (settings.organizationName) {
      doc.fontSize(16).fillColor('#0f172a').text(settings.organizationName, { align: 'center' });
      doc.moveDown(0.5);
    }

    doc.fontSize(20).fillColor('#ea580c').text(form.title, { align: 'center' });
    doc.moveDown(1);

    const qrWidth = 280;
    doc.image(qrPath, (doc.page.width - qrWidth) / 2, doc.y, { width: qrWidth });
    doc.y += qrWidth + 24;

    doc.fontSize(14).fillColor('#0f172a').text('आपला अभिप्राय देण्यासाठी QR कोड स्कॅन करा', { align: 'center' });
    doc.moveDown(0.3);
    doc.fontSize(12).fillColor('#475569').text('Scan the QR code to share your feedback', { align: 'center' });
    doc.moveDown(0.8);
    doc.fontSize(10).fillColor('#64748b').text(`${PUBLIC_PORTAL_URL}/form?${form.hexToken}`, { align: 'center' });

    doc.end();
  });

  // Reports & Filtered Responses
  protectedRouter.get('/reports/summary', async (req, res) => {
    const rows = await queryFilteredResponses(req.query);
    res.json(computeSummaryStats(rows));
  });

  protectedRouter.get('/reports/responses', async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const rows = await queryFilteredResponses(req.query);
    const total = rows.length;
    const start = (page - 1) * limit;
    const items = rows.slice(start, start + limit);
    res.json({ items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
  });

  // Excel Export (.xlsx using existing xlsx package)
  protectedRouter.get('/reports/export/excel', async (req, res) => {
    const rows = await queryFilteredResponses(req.query);
    const stats = computeSummaryStats(rows);
    const settings = await getSettings();

    const wb = XLSX.utils.book_new();
    const summaryData = [
      ['Organization', settings.organizationName || '-'],
      ['Generated At', new Date().toLocaleString('en-IN')],
      ['Date Range', `${req.query.startDate || 'All'} to ${req.query.endDate || 'All'}`],
      ['Total Responses', stats.totalResponses],
      ['Average Rating', stats.avgRating],
      ['5-Star', stats.ratingDistribution[5]],
      ['4-Star', stats.ratingDistribution[4]],
      ['3-Star', stats.ratingDistribution[3]],
      ['2-Star', stats.ratingDistribution[2]],
      ['1-Star', stats.ratingDistribution[1]]
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryData), 'Summary');

    const tableRows = rows.map((r, idx) => ({
      'Sr. No.': idx + 1,
      'Form Title': r.formTitle,
      'Customer Name': r.customerName,
      'Mobile Number': r.phoneNumber,
      'Rating': r.rating,
      'Note / Comment': r.note || '',
      'IP Address': r.meta?.ipAddress || '',
      'Browser': r.meta?.browser || '',
      'OS': r.meta?.os || '',
      'Device': r.meta?.device || '',
      'Language': r.meta?.language || 'mr',
      'Submitted At': new Date(r.submittedAt).toLocaleString('en-IN')
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tableRows), 'Feedback Responses');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    await logSecurityEvent({
      eventType: 'FEEDBACK_REPORT_EXPORTED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { format: 'xlsx', count: rows.length }
    }).catch(() => {});

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="feedback-report.xlsx"');
    res.send(buf);
  });

  // PDF Export (Marathi + English Unicode via NotoSansDevanagari)
  protectedRouter.get('/reports/export/pdf', async (req, res) => {
    const rows = await queryFilteredResponses(req.query);
    const stats = computeSummaryStats(rows);
    const settings = await getSettings();

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36, bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="feedback-report.pdf"');
    doc.pipe(res);

    if (fs.existsSync(FONT_PATH)) {
      doc.font(FONT_PATH);
    }

    const pdfLogo = getEffectiveLogoPath(settings);
    if (pdfLogo) {
      try {
        doc.image(pdfLogo, 36, 30, { fit: [45, 45] });
      } catch {}
    }

    doc.fontSize(15).fillColor('#0f172a').text(
      settings.reportHeader || settings.organizationName || 'Customer Feedback Report / ग्राहक अभिप्राय अहवाल',
      90,
      36
    );
    doc.fontSize(9).fillColor('#475569').text(
      `Generated: ${new Date().toLocaleString('en-IN')} | Range: ${req.query.startDate || 'All'} - ${req.query.endDate || 'All'} | Total: ${stats.totalResponses} | Avg Rating: ${stats.avgRating}★`,
      90,
      56
    );
    doc.moveDown(2);

    // Table Header
    const colX = [36, 68, 175, 290, 365, 405, 575, 660, 740];
    const headers = ['#', 'Form', 'Customer', 'Mobile', '★', 'Note / अभिप्राय', 'IP', 'Device', 'Date'];

    const drawHeader = (y) => {
      doc.rect(36, y, doc.page.width - 72, 20).fill('#f1f5f9');
      doc.fillColor('#0f172a').fontSize(8.5);
      headers.forEach((h, i) => doc.text(h, colX[i] + 2, y + 5, { width: (colX[i + 1] || doc.page.width - 36) - colX[i] - 4, ellipsis: true }));
      return y + 24;
    };

    let y = drawHeader(doc.y + 8);
    doc.fontSize(8);

    rows.forEach((r, idx) => {
      if (y > doc.page.height - 65) {
        doc.addPage();
        if (fs.existsSync(FONT_PATH)) doc.font(FONT_PATH);
        y = drawHeader(36);
        doc.fontSize(8);
      }
      const vals = [
        String(idx + 1),
        r.formTitle,
        r.customerName,
        r.phoneNumber,
        `${r.rating}★`,
        r.note || '-',
        r.meta?.ipAddress || '-',
        `${r.meta?.browser || ''} / ${r.meta?.device || ''}`,
        new Date(r.submittedAt).toLocaleDateString('en-IN')
      ];
      doc.fillColor('#1e293b');
      vals.forEach((v, i) => {
        doc.text(String(v), colX[i] + 2, y, {
          width: (colX[i + 1] || doc.page.width - 36) - colX[i] - 4,
          height: 22,
          ellipsis: true
        });
      });
      y += 24;
    });

    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i);
      if (settings.reportFooter) {
        doc.fontSize(8).fillColor('#64748b').text(settings.reportFooter, 36, doc.page.height - 28);
      }
      doc.fontSize(8).fillColor('#64748b').text(`Page ${i + 1} of ${pages.count}`, doc.page.width - 110, doc.page.height - 28);
    }

    await logSecurityEvent({
      eventType: 'FEEDBACK_REPORT_EXPORTED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { format: 'pdf', count: rows.length }
    }).catch(() => {});

    doc.end();
  });

  // Settings & Organization Logo
  protectedRouter.get('/settings', async (req, res) => {
    const s = await getSettings();
    const effectiveLogo = getEffectiveLogoPath(s);
    const isCustomLogo = Boolean(s.logoPath && fs.existsSync(s.logoPath));
    res.json({
      ...s,
      hasLogo: Boolean(effectiveLogo),
      isCustomLogo,
      logoUrl: effectiveLogo ? '/api/public/feedback/logo/image' : null
    });
  });

  protectedRouter.put('/settings', async (req, res) => {
    const { organizationName, defaultLanguage, reportHeader, reportFooter } = req.body || {};
    const updated = await saveSettings({
      organizationName: String(organizationName ?? '').trim(),
      defaultLanguage: defaultLanguage === 'en' ? 'en' : 'mr',
      reportHeader: String(reportHeader ?? '').trim(),
      reportFooter: String(reportFooter ?? '').trim()
    }, req.user.id);
    res.json({ success: true, settings: updated });
  });

  protectedRouter.post('/settings/logo', logoUpload.single('logo'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Logo image file is required.' });
    const outPath = path.join(LOGO_DIR, 'org-logo.png');
    await sharp(req.file.buffer)
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toFile(outPath);

    const updated = await saveSettings({ logoPath: outPath }, req.user.id);
    await regenerateAllActiveQrs(updated);

    await logSecurityEvent({
      eventType: 'FEEDBACK_LOGO_UPDATED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS'
    }).catch(() => {});

    res.json({ success: true, logoUrl: '/api/public/feedback/logo/image' });
  });

  protectedRouter.delete('/settings/logo', async (req, res) => {
    const s = await getSettings();
    if (s.logoPath && fs.existsSync(s.logoPath)) {
      fs.unlinkSync(s.logoPath);
    }
    const updated = await saveSettings({ logoPath: null }, req.user.id);
    await regenerateAllActiveQrs(updated);
    res.json({ success: true });
  });

  return { publicRouter, protectedRouter };
};
