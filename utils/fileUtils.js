const fs = require('fs');
const path = require('path');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

// Verify the real file signature, not just the client supplied mimetype.
function detectImageType(filePath) {
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(12);
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

// Removes a previously uploaded file given its public path, e.g. "/uploads/abc.png".
function removeUpload(publicPath) {
  if (!publicPath || !publicPath.startsWith('/uploads/')) return;
  const file = path.basename(publicPath);
  const full = path.join(UPLOAD_DIR, file);
  if (full.startsWith(UPLOAD_DIR)) fs.unlink(full, () => {});
}

const resolveUpload = (publicPath) =>
  publicPath && publicPath.startsWith('/uploads/') ? path.join(UPLOAD_DIR, path.basename(publicPath)) : null;

module.exports = { UPLOAD_DIR, detectImageType, removeUpload, resolveUpload };
