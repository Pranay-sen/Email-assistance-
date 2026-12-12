// The app binds to loopback. The HTTPS tunnel overwrites CF-Connecting-IP.
function rateLimit(max, interval) {
  const visitors = new Map();
  const timer = setInterval(() => {
    for (const [key, record] of visitors) if (record.end <= Date.now()) visitors.delete(key);
  }, interval);
  timer.unref();
  return (req, res, next) => {
    const key = req.get('cf-connecting-ip') || req.socket.remoteAddress;
    const now = Date.now();
    let record = visitors.get(key);
    if (!record || record.end <= now) {
      record = { count: 0, end: now + interval };
      visitors.set(key, record);
    }
    if (++record.count > max) return res.status(429).json({ message: 'Too many requests. Please try again later.' });
    next();
  };
}

function httpPolicy(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://*.amazonaws.com; img-src 'self' data: https://*.amazonaws.com; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
  if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
  const origin = req.get('Origin');
  if (origin && !['HEAD', 'GET', 'OPTIONS'].includes(req.method)) {
    let same = false;
    try { same = new URL(origin).host === req.get('Host'); } catch { /* Reject malformed origins. */ }
    if (!same) return res.status(403).json({ message: 'Use Mail to perform this action.' });
  }
  if (req.get('Sec-Fetch-Site') === 'cross-site' && req.method !== 'GET') {
    return res.status(403).json({ message: 'Cross-site action blocked.' });
  }
  next();
}
module.exports = { httpPolicy, rateLimit };
