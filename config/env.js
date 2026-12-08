const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const isProd = process.env.NODE_ENV === 'production';

const required = ['MONGO_URI', 'JWT_SECRET', 'CLIENT_URL'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}
if (isProd && process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must be at least 32 characters in production.');
  process.exit(1);
}

const sameSite = (process.env.NODE_ENV === 'production' ? 'none' : 'lax').toLowerCase();


module.exports = {
  isProd,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigins: process.env.CLIENT_URL.split(',').map((s) => s.trim().replace(/\/$/, '')),
  clientUrl: process.env.CLIENT_URL.split(',')[0].trim().replace(/\/$/, ''),
  cookie: {
    sameSite,
    secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd || sameSite === 'none',
    maxAgeMs: 7 * 24 * 60 * 60 * 1000,
  },
  trustProxy: process.env.TRUST_PROXY === 'true',
  tzOffsetMinutes: Number(process.env.TZ_OFFSET_MINUTES ?? 330),
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'Billing App <no-reply@example.com>',
  },
};
