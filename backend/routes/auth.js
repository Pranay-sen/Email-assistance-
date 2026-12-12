const express = require('express');
const { issueSession, authenticateToken, logout } = require('../session');
const { emailAddress, requestCode, verify } = require('../verification');
const crypto = require('crypto');
require('dotenv').config();
const { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const local = require('../local-files');
const User = require('../models/User');
const router = express.Router();
const s3 = new S3Client({
  region: process.env.AWS_REGION || 'ap-south-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});
const bucket = process.env.S3_BUCKET_NAME || 'mailhawk';
const MAX_AVATAR_SIZE = 10 * 1024 * 1024;
const allowedAvatarTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const hasAwsCredentials = Boolean(
  process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
);


const publicUser = (user, avatarUrl = null) => ({
  id: user._id,
  attachmentLimit: local.ATTACHMENT_LIMIT,
  attachmentStorage: hasAwsCredentials ? 's3' : 'local',
  username: user.username,
  email: user.email,
  nickname: user.nickname || '',
  companyName: user.companyName || '',
  bio: user.bio || '',
  avatarUrl
});

const avatarUrlFor = async (avatarKey) => local.isLocal(avatarKey) ? '/api/auth/avatar/' + avatarKey.split('/')[1] + '?v=' + avatarKey.split('/')[2] : avatarKey
  ? getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: avatarKey }), { expiresIn: 900 })
  : null;

router.post('/verification', requestCode);
router.post('/logout', authenticateToken, logout);

router.post('/register', async (req, res, next) => {
  const { password, code } = req.body;
  const email = emailAddress(req.body.email);
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  if (!email || !username || username.length > 80 || typeof password !== 'string' ||
      password.length < 8 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ message: 'Enter a name, valid email and a password of 8 characters or more (up to 72 bytes).' });
  }
  try {
    if (await User.exists({ $or: [{ email }, { username }] })) {
      return res.status(409).json({ message: 'This email or username is already in use.' });
    }
    if (!await verify(email, code)) return res.status(400).json({ message: 'Invalid or expired verification code.' });
    const user = await User.create({ username, email, password, emailVerifiedAt: new Date() });
    const session = await issueSession(req, res, user);
    res.status(201).json({ user: { ...publicUser(user), sessionExpiresAt: session.expiresAt }, ...session });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'This email or username is already in use.' });
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  const email = emailAddress(req.body.email);
  const { password, code } = req.body;
  try {
    const user = email && await User.findOne({ email });
    if (!user || typeof password !== 'string' || !await user.comparePassword(password)) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    if (!user.emailVerifiedAt) {
      if (!await verify(email, code)) {
        return res.status(403).json({ verificationRequired: true, message: 'Verify this email address to continue.' });
      }
      user.emailVerifiedAt = new Date();
      await user.save();
    }
    const session = await issueSession(req, res, user);
    res.json({ user: { ...publicUser(user), sessionExpiresAt: session.expiresAt }, ...session });
  } catch (error) { next(error); }
});

router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user: { ...publicUser(user, await avatarUrlFor(user.avatarKey)), sessionExpiresAt: new Date(req.user.exp * 1000) } });
  } catch (error) {
    res.status(500).json({ message: 'Error loading profile', error: error.message });
  }
});

router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const fields = ['nickname', 'companyName', 'bio'];
    const updates = {};
    for (const field of fields) {
      if (req.body[field] !== undefined) {
        if (typeof req.body[field] !== 'string') {
          return res.status(400).json({ message: `${field} must be text` });
        }
        updates[field] = req.body[field].trim();
      }
    }
    if (updates.nickname?.length > 80 || updates.companyName?.length > 120 || updates.bio?.length > 500) {
      return res.status(400).json({ message: 'Profile details exceed the allowed length' });
    }
    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user: publicUser(user, await avatarUrlFor(user.avatarKey)) });
  } catch (error) {
    res.status(500).json({ message: 'Error updating profile', error: error.message });
  }
});

router.post('/profile/avatar/presign', authenticateToken, async (req, res) => {
  try {
    if (!hasAwsCredentials) {
      return res.status(503).json({
        message: 'S3 avatar uploads are not configured. Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in backend/.env.'
      });
    }
    const { contentType, size } = req.body;
    if (!allowedAvatarTypes.has(contentType) || !Number.isInteger(size) ||
        size <= 0 || size > MAX_AVATAR_SIZE) {
      return res.status(400).json({ message: 'Avatar must be a JPG, PNG, WEBP, or GIF up to 10 MB' });
    }
    const key = `avatars/${req.user.userId}/${crypto.randomUUID()}`;
    const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType
    }), { expiresIn: 900 });
    res.json({ key, uploadUrl });
  } catch (error) {
    res.status(500).json({ message: 'Error preparing avatar upload', error: error.message });
  }
});

router.post(
  '/profile/avatar/upload',
  authenticateToken,
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], limit: hasAwsCredentials ? MAX_AVATAR_SIZE : local.FILE_LIMIT }),
  async (req, res) => {
    try {

      const contentType = req.headers['content-type'];
      const size = Number(req.headers['content-length']);
      if (!allowedAvatarTypes.has(contentType) || !Number.isInteger(size) ||
          size <= 0 || size > MAX_AVATAR_SIZE || !Buffer.isBuffer(req.body) || req.body.length !== size) {
        return res.status(400).json({ message: 'Avatar must be a JPG, PNG, WEBP, or GIF up to 10 MB' });
      }

      if (!hasAwsCredentials) {
        const file = await local.stage(req.user.userId, 'avatar', contentType, req.body, true);
        await local.retain(req.user.userId, file);
        const old = await User.findByIdAndUpdate(req.user.userId, { avatarKey: file.key });
        if (old && local.isLocal(old.avatarKey)) await local.StoredFile.deleteOne({ key: old.avatarKey });
        if (!old) return res.status(404).json({ message: 'User not found.' });
        return res.json({ user: publicUser(old, await avatarUrlFor(file.key)) });
      }
      const key = `avatars/${req.user.userId}/${crypto.randomUUID()}`;
      await s3.send(new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: req.body,
        ContentType: contentType,
        ContentLength: size
      }));

      const user = await User.findById(req.user.userId);
      if (!user) return res.status(404).json({ message: 'User not found' });
      const oldKey = user.avatarKey;
      user.avatarKey = key;
      await user.save();
      if (oldKey) await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: oldKey }));
      res.json({ user: publicUser(user, await avatarUrlFor(user.avatarKey)) });
    } catch (error) {
      console.error('Error uploading avatar:', error);
      res.status(500).json({ message: 'Error uploading avatar', error: error.message });
    }
  }
);

router.put('/profile/avatar', authenticateToken, async (req, res) => {
  try {
    if (!hasAwsCredentials) {
      return res.status(503).json({
        message: 'S3 avatar uploads are not configured. Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in backend/.env.'
      });
    }
    const { key } = req.body;
    if (typeof key !== 'string' || !key.startsWith(`avatars/${req.user.userId}/`)) {
      return res.status(400).json({ message: 'Invalid avatar upload' });
    }
    const user = await User.findById(req.user.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const oldKey = user.avatarKey;
    user.avatarKey = key;
    await user.save();
    if (oldKey) await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: oldKey }));
    res.json({ user: publicUser(user, await avatarUrlFor(user.avatarKey)) });
  } catch (error) {
    res.status(500).json({ message: 'Error saving avatar', error: error.message });
  }
});

router.get('/users/:userId/avatar', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).select('avatarKey');
    if (!user?.avatarKey) return res.status(404).json({ message: 'Avatar not found' });
    res.json({ url: await avatarUrlFor(user.avatarKey) });
  } catch (error) {
    res.status(500).json({ message: 'Error loading avatar', error: error.message });
  }
});

router.get('/avatar/:userId', authenticateToken, async (req, res, next) => {
  try {
    const user = await User.findById(req.params.userId).select('avatarKey');
    if (!local.isLocal(user?.avatarKey)) return res.sendStatus(404);
    return await local.deliver(user.avatarKey, res, true);
  } catch (error) { next(error); }
});

module.exports = router;
