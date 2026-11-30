const path = require('path');
const os = require('os');

// ============================================================
// GCASH RECEIPT OCR
//
// Reads a GCash receipt screenshot and pulls out the reference number and
// the amount, so the player does not have to type them.
//
// The English model ships inside node_modules (@tesseract.js-data/eng), so
// the server never has to download it from a CDN at runtime. One worker is
// created on first use and reused; tesseract processes one job at a time.
//
// GCash receipts print the reference as 13 digits, grouped 4-3-6:
//     Ref No. 1234 567 891011      Nov 30, 2026 10:22 PM
// and the amount as:
//     Total Amount Sent   ₱30.00
// ============================================================

let workerPromise = null;

const getWorker = () => {
  if (!workerPromise) {
    const { createWorker } = require('tesseract.js');
    let langPath;
    try {
      langPath = path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
    } catch {
      langPath = undefined; // fall back to tesseract.js's default CDN
    }
    workerPromise = createWorker('eng', 1, {
      langPath,
      gzip: true,
      cachePath: path.join(os.tmpdir(), 'silong-tesseract'),
      logger: () => {}
    }).catch((err) => {
      workerPromise = null; // let the next request try again
      throw err;
    });
  }
  return workerPromise;
};

// Letters OCR commonly reads in place of digits on a receipt.
const DIGIT_LOOKALIKES = { O: '0', o: '0', D: '0', Q: '0', I: '1', l: '1', '|': '1', i: '1', L: '1',
  Z: '2', z: '2', S: '5', s: '5', B: '8', G: '6', b: '6', T: '7', g: '9', q: '9' };

const toDigits = (s) => s.split('').map(c => DIGIT_LOOKALIKES[c] ?? c).join('');

/** Keeps only digits. "1234 567 891011" -> "1234567891011" */
const normalizeReference = (ref) => String(ref || '').replace(/\D/g, '');

const REF_LABEL = /\b(?:ref(?:erence)?\.?\s*(?:no\.?|number|num|#)?|transaction\s*(?:id|no\.?))\s*[:.#]?/i;

/**
 * Finds the GCash reference number in OCR text.
 * Returns the digits only, or null.
 */
const extractReference = (text) => {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  // 1. A line that names itself as the reference ("Ref No. ...").
  //    Look on that line and, when the number wrapped, the next one.
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(REF_LABEL);
    if (!m) continue;
    const after = lines[i].slice(m.index + m[0].length) + ' ' + (lines[i + 1] || '');
    // Only the stretch that looks like a number: digits, spaces and lookalikes.
    const candidates = after.match(/[0-9OoDQIl|iLZzSsBGbTgq][0-9OoDQIl|iLZzSsBGbTgq \-]{7,24}/g) || [];
    for (const c of candidates) {
      const digits = normalizeReference(toDigits(c));
      if (digits.length >= 13) return digits.slice(0, 13);
      if (digits.length >= 10) return digits; // non-standard length, still the labelled number
    }
  }

  // 2. No label survived OCR: any 13-digit number grouped like a GCash ref.
  const grouped = text.match(/(?<!\d)(\d{4})[ \-]?(\d{3})[ \-]?(\d{6})(?!\d)/);
  if (grouped) return grouped[1] + grouped[2] + grouped[3];

  return null;
};

const parseMoney = (s) => {
  const n = parseFloat(String(s).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

/** Finds the amount paid. Prefers "Total Amount Sent", then "Amount". */
const extractAmount = (text) => {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const money = /(?:₱|PHP|Php|P)?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})|[0-9]+\.[0-9]{2})/;

  const find = (labelRe) => {
    for (let i = 0; i < lines.length; i++) {
      if (!labelRe.test(lines[i])) continue;
      const rest = lines[i].replace(labelRe, ' ');
      const m = rest.match(money) || (lines[i + 1] || '').match(money);
      if (m) return parseMoney(m[1]);
    }
    return null;
  };

  return find(/total\s*amount(\s*sent)?/i)
    ?? find(/amount(\s*sent|\s*paid)?/i)
    ?? (() => {
      const m = text.match(/₱\s*([0-9,]+\.[0-9]{2})/);
      return m ? parseMoney(m[1]) : null;
    })();
};

/** Does the text look like it came from a GCash receipt at all? */
const looksLikeGcash = (text) => /g\s*cash|sent\s*via|express\s*send|ref(erence)?\.?\s*no/i.test(text);

/**
 * Runs OCR on an image buffer.
 * Returns { text, confidence, reference, amount, looks_like_gcash }.
 */
const scanReceipt = async (buffer, { timeoutMs = 45000 } = {}) => {
  const worker = await getWorker();
  const job = worker.recognize(buffer);
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('OCR timed out')), timeoutMs));
  const { data } = await Promise.race([job, timeout]);
  const text = data.text || '';
  return {
    text,
    confidence: typeof data.confidence === 'number' ? data.confidence : null,
    reference: extractReference(text),
    amount: extractAmount(text),
    looks_like_gcash: looksLikeGcash(text)
  };
};

module.exports = { scanReceipt, extractReference, extractAmount, normalizeReference, looksLikeGcash };
