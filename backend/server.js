const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const mongoose = require('mongoose');
const { httpPolicy, rateLimit } = require('./http-policy');

const app = express();
app.disable('x-powered-by');
app.use(httpPolicy);
const parseJson = express.json({ limit: '150kb' });
app.use((req, res, next) => {
  if (['/api/mail/attachments/upload', '/api/auth/profile/avatar/upload'].includes(req.path)) return next();
  parseJson(req, res, next);
});
app.use('/api/auth/verification', rateLimit(12, 15 * 60000));
app.use(['/api/auth/login', '/api/auth/register'], rateLimit(30, 15 * 60000));
const attachmentRequests = rateLimit(100, 10 * 60000);
const uploadParts = rateLimit(650, 10 * 60000);
app.use('/api/mail/attachments', (req, res, next) => {
  const isChunk = req.method === 'PUT' && req.path.startsWith('/chunked/');
  (isChunk ? uploadParts : attachmentRequests)(req, res, next);
});
app.use('/api/ai', rateLimit(40, 10 * 60000));
app.use('/api', (req, res, next) => {
  const send = res.json.bind(res);
  res.json = value => {
    if (value && Object.hasOwn(value, 'error')) delete value.error;
    return send(value);
  };
  next();
});
app.get('/api/health', (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable', app: 'hawk-mail' });
});
app.use('/api/auth', require('./routes/auth'));
app.use('/api/mail', require('./routes/mail'));
app.use('/api/ai', (req, res, next) => {
  if (!process.env.GROQ_API_KEY && req.path !== '/caffeena') {
    return res.status(503).json({ message: 'The workspace owner has not connected Groq yet.' });
  }
  next();
}, require('./routes/ai'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api', (_req, res) => res.status(404).json({ message: 'Endpoint not found.' }));
const dist = path.join(__dirname, '../frontend/dist');
app.use(express.static(dist, { index: false }));
app.get(['/', '/login', '/register'], (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')));
app.use((err, _req, res, _next) => {
  const status = err.status || (err.name === 'CastError' || err.name === 'ValidationError' ? 400 : 500);
  res.status(status).json({ message: status === 413 ? 'File or message exceeds the size limit.' :
    status === 400 ? 'Check the details and try again.' : 'Request could not be completed. Try again shortly.' });
});

async function start() {
  if ((process.env.JWT_SECRET || '').length < 32) throw new Error('Set a strong JWT_SECRET in backend/.env.');
  await mongoose.connect(process.env.MONGODB_URL || 'mongodb://127.0.0.1:27028/hawkmail', { serverSelectionTimeoutMS: 6000 });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const port = Number(process.env.PORT || 3001);
  app.listen(port, '127.0.0.1', () => console.log('Hawk Mail is listening on 127.0.0.1:' + port));
}
start().catch(error => { console.error('Hawk Mail could not start:', error.name); process.exitCode = 1; });
