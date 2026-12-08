const router = require('express').Router();
const { body, param } = require('express-validator');
const c = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validationMiddleware');
const { authLimiter } = require('../middleware/rateLimiters');

const password = (field = 'password') =>
  body(field)
    .isLength({ min: 8, max: 72 }).withMessage('Password must be 8 to 72 characters')
    .matches(/[A-Za-z]/).withMessage('Password must contain a letter')
    .matches(/\d/).withMessage('Password must contain a number');

const email = body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail({ gmail_remove_dots: false });
const phone = body('phone').trim().matches(/^[0-9+\-\s]{7,15}$/).withMessage('Enter a valid phone number');
const name = body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2 to 80 characters');

router.post('/register', authLimiter, [
  name, email, phone, password(),
  body('confirmPassword').custom((v, { req }) => v === req.body.password).withMessage('Passwords do not match'),
  validate,
], c.register);

router.post('/login', authLimiter, [email, body('password').notEmpty().withMessage('Password is required'), validate], c.login);
router.post('/logout', c.logout);
router.get('/me', protect, c.me);

router.put('/profile', protect, [
  body('name').optional().trim().isLength({ min: 2, max: 80 }),
  body('phone').optional().trim().matches(/^[0-9+\-\s]{7,15}$/).withMessage('Enter a valid phone number'),
  body('email').optional().trim().isEmail().normalizeEmail({ gmail_remove_dots: false }),
  validate,
], c.updateProfile);

router.put('/password', protect, [
  body('currentPassword').notEmpty().withMessage('Current password is required'),
  password('newPassword'),
  validate,
], c.changePassword);

router.post('/forgot-password', authLimiter, [email, validate], c.forgotPassword);
router.post('/reset-password/:token', authLimiter, [
  param('token').isHexadecimal().isLength({ min: 64, max: 64 }).withMessage('Invalid reset token'),
  password(),
  body('confirmPassword').custom((v, { req }) => v === req.body.password).withMessage('Passwords do not match'),
  validate,
], c.resetPassword);

module.exports = router;
