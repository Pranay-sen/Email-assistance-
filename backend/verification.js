const crypto = require('node:crypto');
const mongoose = require('mongoose');

const Challenge = mongoose.model('EmailChallenge', new mongoose.Schema({
  _id: String,
  digest: String,
  attempts: Number,
  nextRequest: Date,
  expiresAt: { type: Date, expires: 0 }
}));
const codeLifetime = 10 * 60 * 1000;

function emailAddress(value) {
  if (typeof value !== 'string') return '';
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) ? email : '';
}
function digest(email, code) {
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update(email + '\0' + code).digest('hex');
}
function makeCode(email) {
  const code = String(crypto.randomInt(1000000)).padStart(6, '0');
  return { code, fields: { digest: digest(email, code), attempts: 5, expiresAt: new Date(Date.now() + codeLifetime) } };
}

async function requestCode(req, res, next) {
  const email = emailAddress(req.body?.email);
  if (!email) return res.status(400).json({ message: 'Enter a valid email address.' });
  const gmail = require('./gmail').transport();
  const auto = gmail || Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
  const { code, fields } = makeCode(email);
  try {
    await Challenge.findOneAndUpdate({ _id: email, nextRequest: { $lte: new Date() } }, {
      $set: { ...fields, digest: auto ? fields.digest : null, nextRequest: new Date(Date.now() + 60000) }
    }, { upsert: true });
    if (gmail) {
      try {
        await gmail.sendMail({ from: require('./gmail').sender, to: email, subject: 'Email verification code', text: 'Your verification code is ' + code + '. It expires in 10 minutes.' });
      } catch { return res.status(503).json({ message: 'Gmail could not send the code. Check the sender setup and try again in a minute.' }); }
    } else if (auto) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(12000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.RESEND_API_KEY },
        body: JSON.stringify({ from: process.env.MAIL_FROM, to: [email], subject: 'Your email verification code',
          text: 'Your verification code is ' + code + '. It expires in 10 minutes. Only enter it in Mail.' })
      });
      if (!response.ok) return res.status(503).json({ message: 'Email delivery is unavailable. Try again in a minute.' });
    }
    res.status(202).json({ manual: !auto, message: auto ? 'Check your email for a six-digit code.' : 'Your request is ready. The workspace owner will email your code.' });
  } catch (error) {
    if (error.code === 11000) return res.status(429).json({ message: 'Please wait one minute before requesting another code.' });
    next(error);
  }
}

async function verify(email, code) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const eligible = { _id: email, expiresAt: { $gt: new Date() }, attempts: { $gt: 0 } };
  const candidate = digest(email, code);
  if (await Challenge.findOneAndDelete({ ...eligible, digest: candidate })) return true;
  await Challenge.updateOne({ ...eligible, digest: { $ne: candidate } }, { $inc: { attempts: -1 } });
  return false;
}

async function prepareManualEmail(email) {
  const { fields, code } = makeCode(email);
  const request = await Challenge.findOneAndUpdate({ _id: email, expiresAt: { $gt: new Date() } }, { $set: fields });
  if (!request) throw new Error('Ask this user to request a code on the sign-up page first.');
  return code;
}

module.exports = { emailAddress, verify, requestCode, prepareManualEmail };
