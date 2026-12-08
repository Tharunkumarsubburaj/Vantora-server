const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const ApiError = require('../utils/ApiError');
const { UPLOAD_DIR, detectImageType } = require('../utils/fileUtils');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  // Random server generated name: the client supplied filename is never used.
  filename: (_req, file, cb) => cb(null, `${crypto.randomBytes(16).toString('hex')}${EXT[file.mimetype] || ''}`),
});

const make = (allowed) =>
  multer({
    storage,
    limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) =>
      allowed.includes(file.mimetype) ? cb(null, true) : cb(ApiError.badRequest(`Only ${allowed.map((m) => m.split('/')[1]).join(', ')} images are allowed`)),
  });

// Food images: jpeg, png, webp. Logos: jpeg or png only (PDFKit cannot embed webp).
const foodUpload = make(['image/jpeg', 'image/png', 'image/webp']).single('image');
const logoUpload = make(['image/jpeg', 'image/png']).single('logo');

// After multer: confirm the magic bytes match an image. Rejects renamed non-image files.
function verifyImage(req, _res, next) {
  if (!req.file) return next();
  const type = detectImageType(req.file.path);
  const ok = type && req.file.mimetype === `image/${type}`;
  if (!ok) {
    fs.unlink(req.file.path, () => {});
    return next(ApiError.badRequest('Uploaded file is not a valid image'));
  }
  req.file.publicPath = `/uploads/${path.basename(req.file.path)}`;
  return next();
}

const wrap = (uploader) => (req, res, next) => uploader(req, res, (err) => (err ? next(err) : verifyImage(req, res, next)));

module.exports = { foodUpload: wrap(foodUpload), logoUpload: wrap(logoUpload) };
