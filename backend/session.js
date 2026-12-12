const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const TTL = 30 * 60 * 1000;
const sessions = mongoose.model('Session', new mongoose.Schema({
  _id: String,
  expiresAt: { type: Date, expires: 0 }
}));

function cookieOptions(req) {
  // Plain HTTP is supported only for loopback development.
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(req.hostname);
  return { httpOnly: true, secure: !local || req.secure, sameSite: 'lax', path: '/' };
}

async function issueSession(req, res, user) {
  const sid = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + TTL);
  const token = jwt.sign({ userId: user._id, sid }, process.env.JWT_SECRET, { expiresIn: '30m' });
  await sessions.create({ _id: sid, expiresAt });
  res.cookie('hawk_session', token, { ...cookieOptions(req), maxAge: TTL });
  return { expiresAt, ...(req.get('X-Hawk-Client') === 'browser' ? {} : { token }) };
}

async function authenticateToken(req, res, next) {
  const cookie = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('hawk_session='));
  const token = req.get('Authorization')?.replace(/^Bearer /i, '') || cookie?.slice(13);
  if (!token) return res.status(401).json({ message: 'Please sign in.' });
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ message: 'Your session expired. Sign in again.' });
  }
  try {
    if (!claims.sid || !await sessions.exists({ _id: claims.sid, expiresAt: { $gt: new Date() } })) {
      return res.status(401).json({ message: 'Your session expired. Sign in again.' });
    }
    req.user = claims;
    next();
  } catch (error) { next(error); }
}

async function logout(req, res, next) {
  try {
    await sessions.deleteOne({ _id: req.user.sid });
    res.clearCookie('hawk_session', cookieOptions(req)).sendStatus(204);
  } catch (error) { next(error); }
}

module.exports = { issueSession, authenticateToken, logout };
