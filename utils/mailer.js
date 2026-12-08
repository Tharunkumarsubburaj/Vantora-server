const env = require('../config/env');

// Sends mail when SMTP is configured. Returns true when an email was handed to the SMTP server.
async function sendMail({ to, subject, text, html }) {
  if (!env.smtp.host) return false;
  const nodemailer = require('nodemailer');
  const transport = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  });
  await transport.sendMail({ from: env.smtp.from, to, subject, text, html });
  return true;
}

module.exports = { sendMail };
