const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|webp/;
  const ext = allowed.test(path.extname(file.originalname).toLowerCase());
  const mime = allowed.test(file.mimetype);
  if (ext && mime) cb(null, true);
  else cb(new Error('Only image files (jpeg, jpg, png, webp) are allowed'));
};

/**
 * An image uploader that writes into uploads/<subdir>/<prefix>-<unique>.<ext>.
 * Served back at /uploads/<subdir>/... by the static route in server.js.
 */
const makeUploader = (subdir, prefix) => multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(uploadDir, subdir);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${prefix}-${unique}${path.extname(file.originalname).toLowerCase()}`);
    }
  }),
  fileFilter,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024 }
});

// Default export stays the NGO planting-report uploader, so existing
// routes that `require('../middleware/upload.middleware')` are unchanged.
const upload = makeUploader('reports', 'report');
upload.makeUploader = makeUploader;
upload.uploadDir = uploadDir;

module.exports = upload;
