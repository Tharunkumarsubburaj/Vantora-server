const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../config/env');
const User = require('../models/User');
const BusinessSettings = require('../models/BusinessSettings');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendMail } = require('../utils/mailer');

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.cookie.secure,
  sameSite: env.cookie.sameSite,
  maxAge: env.cookie.maxAgeMs,
  path: '/',
});

function issueToken(res, user) {
  const token = jwt.sign({ id: user._id.toString() }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
  res.cookie('token', token, cookieOptions());
}

exports.register = asyncHandler(async (req, res) => {
  const { name, email, phone, password } = req.body;
  if (await User.findOne({ email: email.toLowerCase() })) throw ApiError.conflict('An account with this email already exists');

  const user = await User.create({ name, email, phone, password });
  // Each user gets an independent settings document from day one.
  await BusinessSettings.create({ userId: user._id, businessName: `${name}'s Restaurant`, ownerName: name, phone, email });

  issueToken(res, user);
  res.status(201).json({ success: true, user });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  // Same message for unknown email and wrong password to avoid account enumeration.
  if (!user || !(await user.comparePassword(password))) throw ApiError.unauthorized('Invalid email or password');
  issueToken(res, user);
  res.json({ success: true, user });
});

exports.logout = (_req, res) => {
  const { maxAge, ...opts } = cookieOptions();
  res.clearCookie('token', opts);
  res.json({ success: true, message: 'Logged out' });
};

exports.me = (req, res) => res.json({ success: true, user: req.user });

exports.updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, email } = req.body;
  if (email && email.toLowerCase() !== req.user.email) {
    if (await User.findOne({ email: email.toLowerCase(), _id: { $ne: req.userId } })) throw ApiError.conflict('Email is already in use');
    req.user.email = email;
  }
  if (name) req.user.name = name;
  if (phone) req.user.phone = phone;
  await req.user.save();
  res.json({ success: true, user: req.user });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.userId).select('+password');
  if (!(await user.comparePassword(currentPassword))) throw ApiError.badRequest('Current password is incorrect');
  user.password = newPassword;
  await user.save();
  issueToken(res, user); // keep this session alive, older sessions are invalidated
  res.json({ success: true, message: 'Password updated' });
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  const generic = { success: true, message: 'If an account exists for that email, a reset link has been sent.' };
  const user = await User.findOne({ email: req.body.email.toLowerCase() });
  if (!user) return res.json(generic);

  const raw = user.createResetToken();
  await user.save({ validateBeforeSave: false });
  const resetUrl = `${env.clientUrl}/reset-password/${raw}`;

  let emailed = false;
  try {
    emailed = await sendMail({
      to: user.email,
      subject: 'Reset your password',
      text: `Use this link to reset your password (valid for 30 minutes): ${resetUrl}`,
      html: `<p>Use this link to reset your password. It is valid for 30 minutes.</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
    });
  } catch (e) {
    console.error('Reset email failed:', e.message);
  }

  if (!emailed && !env.isProd) {
    console.log(`[dev] Password reset link for ${user.email}: ${resetUrl}`);
    return res.json({ ...generic, devResetUrl: resetUrl });
  }
  return res.json(generic);
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');
  const user = await User.findOne({ resetPasswordToken: hashed, resetPasswordExpires: { $gt: new Date() } }).select(
    '+resetPasswordToken +resetPasswordExpires'
  );
  if (!user) throw ApiError.badRequest('Reset link is invalid or has expired');
  user.password = req.body.password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();
  issueToken(res, user);
  res.json({ success: true, user });
});
