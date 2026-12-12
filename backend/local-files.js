const mongoose = require('mongoose');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');

// Small installations keep file bytes in the same backup as accounts and mail.
// Larger attachments still use the original S3 multipart flow when configured.
const FILE_LIMIT = 8 * 1024 * 1024;
const CHUNK_SIZE = 10 * 1024 * 1024;
const ATTACHMENT_LIMIT = 500 * 1024 * 1024;
const StoredFile = mongoose.model('StoredFile', new mongoose.Schema({
  key: { type: String, unique: true },
  owner: { type: mongoose.Schema.Types.ObjectId, index: true },
  name: String, contentType: String, size: Number, bytes: Buffer, chunked: Boolean,
  expiresAt: { type: Date, expires: 0 }
}));
const chunkSchema = new mongoose.Schema({
  file: mongoose.Schema.Types.ObjectId, index: Number, bytes: Buffer,
  expiresAt: { type: Date, expires: 0 }
});
chunkSchema.index({ file: 1, index: 1 }, { unique: true });
const FileChunk = mongoose.model('FileChunk', chunkSchema);

async function startUpload(owner, name, size) {
  const file = await StoredFile.create({
    owner, name, size, contentType: 'application/octet-stream', chunked: true,
    key: owner + '/local-' + crypto.randomUUID(),
    expiresAt: new Date(Date.now() + 86400000)
  });
  return { id: file.id, key: file.key, name, size, contentType: file.contentType, chunkSize: CHUNK_SIZE };
}

async function storeChunk(owner, id, index, bytes) {
  const file = await StoredFile.findOne({ _id: id, owner, chunked: true, expiresAt: { $gt: new Date() } }).select('size expiresAt');
  if (!file) return false;
  const remaining = file.size - index * CHUNK_SIZE;
  if (remaining <= 0 || !Buffer.isBuffer(bytes) || bytes.length !== Math.min(remaining, CHUNK_SIZE)) return false;
  await FileChunk.updateOne({ file: id, index }, {
    $setOnInsert: { bytes, expiresAt: new Date(file.expiresAt.getTime() + 86400000) }
  }, { upsert: true });
  return true;
}

async function stage(owner, name, contentType, bytes, avatar = false) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > FILE_LIMIT) {
    throw new Error('Local files must be between 1 byte and 8 MB.');
  }
  const key = (avatar ? 'avatars/' : '') + owner + '/local-' + crypto.randomUUID();
  const file = await StoredFile.create({ key, owner, name, contentType, size: bytes.length, bytes,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) });
  return { id: file.id, key, name, contentType, size: bytes.length };
}
function isLocal(key) { return typeof key === 'string' && /\/local-[a-f0-9-]{36}$/.test(key); }
async function retain(owner, attachment) {
  const filter = {
    key: attachment.key, owner, _id: attachment._id || attachment.id,
    contentType: attachment.contentType, name: attachment.name, size: attachment.size
  };
  const file = await StoredFile.findOne(filter).select('chunked size expiresAt');
  if (!file || (file.expiresAt && file.expiresAt <= new Date())) throw new Error('The attachment has expired. Attach it again.');
  if (file.chunked) {
    const count = await FileChunk.countDocuments({ file: file._id });
    if (count !== Math.ceil(file.size / CHUNK_SIZE)) throw new Error('The attachment upload is incomplete.');
    await FileChunk.updateMany({ file: file._id }, { $unset: { expiresAt: 1 } });
  }
  await StoredFile.updateOne(filter, { $unset: { expiresAt: 1 } });
}
async function deliver(key, res, asAvatar = false) {
  const file = await StoredFile.findOne({ key });
  if (!file) return res.status(404).json({ message: 'File unavailable.' });
  res.set('X-Content-Type-Options', 'nosniff').set('Cache-Control', 'private, no-store');
  if (asAvatar) res.type(file.contentType);
  else res.attachment(file.name).type('application/octet-stream');
  if (file.chunked) {
    res.set('Content-Length', String(file.size));
    const chunks = FileChunk.find({ file: file._id }).sort({ index: 1 }).cursor({ batchSize: 1 });
    async function* bytes() { for await (const chunk of chunks) yield chunk.bytes; }
    try { await pipeline(bytes(), res); } finally { await chunks.close(); }
    return;
  }
  return res.send(file.bytes);
}
module.exports = { stage, retain, deliver, StoredFile, isLocal, FILE_LIMIT, ATTACHMENT_LIMIT, CHUNK_SIZE, startUpload, storeChunk };
