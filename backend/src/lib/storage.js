/**
 * Local storage for Supabase migration.
 * Files stored in UPLOAD_DIR/bucket/path. createSignedUrl returns app-relative URL.
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
const JWT_SECRET = process.env.JWT_SECRET || 'storage-secret';

function getLocalPath(bucket, storagePath) {
  return path.join(UPLOAD_DIR, bucket, storagePath);
}

function signToken(bucket, storagePath, expiresAt) {
  const payload = `${bucket}:${storagePath}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('hex').slice(0, 32);
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

function verifyToken(token) {
  try {
    const decoded = Buffer.from(token, 'base64url').toString();
    const [bucket, storagePath, expiresStr, sig] = decoded.split(':');
    const expiresAt = parseInt(expiresStr, 10);
    if (Date.now() > expiresAt) return null;
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${bucket}:${storagePath}:${expiresStr}`).digest('hex').slice(0, 32);
    if (sig !== expected) return null;
    return { bucket, storagePath };
  } catch {
    return null;
  }
}

async function upload(bucket, storagePath, fileBuffer) {
  const fullPath = getLocalPath(bucket, storagePath);
  const dir = path.dirname(fullPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(fullPath, fileBuffer);
  return createSignedUrl(bucket, storagePath, 60 * 60 * 24); // 24h for display URLs
}

async function remove(bucket, paths) {
  for (const p of paths || []) {
    try {
      const fullPath = getLocalPath(bucket, p);
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } catch (e) {
      console.warn('Storage remove warning:', e.message);
    }
  }
}

async function createSignedUrl(bucket, storagePath, expiresIn = 60) {
  const fullPath = getLocalPath(bucket, storagePath);
  if (!fs.existsSync(fullPath)) {
    return { data: null, error: { message: 'File not found' } };
  }
  const expiresAt = Date.now() + expiresIn * 1000;
  const token = signToken(bucket, storagePath, expiresAt);
  const baseUrl = process.env.API_BASE_URL || 'http://localhost:5000';
  const signedUrl = `${baseUrl}/api/storage/download?token=${token}`;
  return { data: { signedUrl }, error: null };
}

module.exports = { remove, createSignedUrl, getLocalPath, verifyToken, upload };
