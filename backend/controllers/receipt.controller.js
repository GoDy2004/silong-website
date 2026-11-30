const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const ocr = require('../services/receiptOcr.service');

// ============================================================
// GCASH RECEIPT UPLOAD + OCR
//
// The player uploads a screenshot of the GCash receipt from the in-game
// shop. The server stores it, reads it with OCR and sends back the
// reference number and amount, which the game fills into the form.
//
// Receipts carry the sender's name and phone number, so they are kept in
// private_uploads/ (NOT the public /uploads static folder). Admins fetch
// them through an authenticated route.
// ============================================================

const RECEIPT_DIR = path.join(__dirname, '..', 'private_uploads', 'receipts');
const MAX_BYTES = parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024;

const sniffImage = (buf) => {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return { ext: '.png', mime: 'image/png' };
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return { ext: '.jpg', mime: 'image/jpeg' };
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { ext: '.webp', mime: 'image/webp' };
  return null;
};

const MIME_BY_EXT = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

/**
 * POST /api/game/receipts/scan   { image_base64 }
 *
 * Returns { receipt_id, reference_number, amount, confidence, warnings[] }.
 * A failed read is not an error: the receipt is still saved and the player
 * can type the reference themselves.
 */
const scanReceipt = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    let b64 = String(req.body.image_base64 || '');
    const comma = b64.indexOf(',');
    if (b64.startsWith('data:') && comma > -1) b64 = b64.slice(comma + 1);
    if (!b64) return res.status(400).json({ error: 'Upload a screenshot of your GCash receipt.' });

    const buf = Buffer.from(b64, 'base64');
    if (buf.length > MAX_BYTES) {
      return res.status(413).json({ error: 'That image is too large. Please upload a screenshot under 5 MB.' });
    }
    const kind = sniffImage(buf);
    if (!kind) return res.status(400).json({ error: 'Please upload a PNG, JPG or WebP screenshot.' });

    const sha = crypto.createHash('sha256').update(buf).digest('hex');

    // The same screenshot cannot pay for two purchases.
    const [[existing]] = await db.query('SELECT * FROM gcash_receipts WHERE image_sha256 = ?', [sha]);
    if (existing) {
      if (existing.purchase_id || existing.player_id !== pid) {
        return res.status(409).json({
          error: 'This receipt has already been used for a purchase.',
          code: 'RECEIPT_ALREADY_USED'
        });
      }
      // Same player re-uploading before submitting: hand back the first read.
      return res.json(await buildResponse(existing));
    }

    fs.mkdirSync(RECEIPT_DIR, { recursive: true });
    const filename = `receipt-${pid}-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${kind.ext}`;
    await fs.promises.writeFile(path.join(RECEIPT_DIR, filename), buf);

    let result = { text: '', confidence: null, reference: null, amount: null, looks_like_gcash: false };
    try {
      result = await ocr.scanReceipt(buf);
    } catch (e) {
      console.error('Receipt OCR failed:', e.message);
    }

    const [ins] = await db.query(
      `INSERT INTO gcash_receipts
         (player_id, image_url, image_sha256, ocr_reference, ocr_amount, ocr_text, ocr_confidence)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [pid, filename, sha, result.reference, result.amount,
       (result.text || '').slice(0, 5000), result.confidence]
    );
    const [[row]] = await db.query('SELECT * FROM gcash_receipts WHERE receipt_id = ?', [ins.insertId]);
    const out = await buildResponse(row, result.looks_like_gcash);
    res.status(201).json(out);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not process the receipt. Please try again.' });
  }
};

const buildResponse = async (row, looksLikeGcash = true) => {
  const warnings = [];
  if (!row.ocr_reference) {
    warnings.push("We couldn't read the reference number. Please type it from your receipt.");
  } else {
    const [[dupe]] = await db.query(
      `SELECT purchase_id FROM coin_purchase_requests
       WHERE REPLACE(REPLACE(gcash_reference_number, ' ', ''), '-', '') = ? LIMIT 1`,
      [row.ocr_reference]
    );
    if (dupe) warnings.push('This reference number was already submitted before.');
  }
  if (!looksLikeGcash) warnings.push("This doesn't look like a GCash receipt. Double-check the screenshot.");

  return {
    receipt_id: row.receipt_id,
    reference_number: row.ocr_reference,
    // Shown to the player the way GCash prints it: 1234 567 891011
    reference_display: row.ocr_reference && row.ocr_reference.length === 13
      ? `${row.ocr_reference.slice(0, 4)} ${row.ocr_reference.slice(4, 7)} ${row.ocr_reference.slice(7)}`
      : row.ocr_reference,
    amount: row.ocr_amount !== null ? Number(row.ocr_amount) : null,
    confidence: row.ocr_confidence !== null ? Number(row.ocr_confidence) : null,
    warnings
  };
};

/** GET /api/admin/receipts/:id/image  (admin only) */
const adminGetReceiptImage = async (req, res) => {
  try {
    const [[row]] = await db.query('SELECT image_url FROM gcash_receipts WHERE receipt_id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Receipt not found' });
    const file = path.join(RECEIPT_DIR, path.basename(row.image_url));
    if (!fs.existsSync(file)) {
      return res.status(410).json({ error: 'The receipt image is no longer on the server.' });
    }
    res.setHeader('Content-Type', MIME_BY_EXT[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=300');
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load receipt' });
  }
};

module.exports = { scanReceipt, adminGetReceiptImage, RECEIPT_DIR };
