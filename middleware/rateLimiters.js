const rateLimit = require('express-rate-limit');

const json = (message) => (_req, res) => res.status(429).json({ success: false, message });

// Strict limiter for credential endpoints (login, register, forgot/reset password)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: json('Too many attempts. Please try again in 15 minutes.'),
});

// General API limiter
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: json('Too many requests. Please slow down.'),
});

module.exports = { authLimiter, apiLimiter };
