const router = require('express').Router();
const { body } = require('express-validator');
const c = require('../controllers/settingsController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validationMiddleware');
const { logoUpload } = require('../middleware/uploadMiddleware');
const { STATE_CODES } = require('../utils/indianStates');

router.use(protect);

router.get('/', c.get);

router.put('/', [
  body('businessName').optional().trim().isLength({ min: 1, max: 120 }).withMessage('Business name is required'),
  body('ownerName').optional().trim().isLength({ max: 80 }),
  body('phone').optional({ values: 'falsy' }).trim().matches(/^[0-9+\-\s]{7,15}$/).withMessage('Enter a valid phone number'),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Enter a valid email'),
  body('address').optional().trim().isLength({ max: 400 }),
  body('gstin').optional({ values: 'falsy' }).trim().toUpperCase().matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/).withMessage('Invalid GSTIN format'),
  body('stateCode').optional({ values: 'falsy' }).custom((v) => STATE_CODES.has(v)).withMessage('Select a valid state'),
  body('invoicePrefix').optional().trim().matches(/^[A-Za-z0-9]{1,10}$/).withMessage('Prefix must be 1 to 10 letters or digits'),
  body('invoiceFormat').optional().trim().custom((v) => v.includes('{SEQ}')).withMessage('Invoice format must contain {SEQ}')
    .custom((v) => /^[A-Za-z0-9{}\-/_ ]+$/.test(v)).withMessage('Invoice format has invalid characters'),
  body('footerMessage').optional().trim().isLength({ max: 300 }),
  body('gst.enabled').optional().isBoolean(),
  body('gst.defaultRate').optional().isIn([0, 5, 12, 18, 28]).withMessage('Unsupported GST rate'),
  body('gst.priceMode').optional().isIn(['exclusive', 'inclusive']),
  body('gst.allowedRates').optional().isArray(),
  body('gst.allowedRates.*').optional().isIn([0, 5, 12, 18, 28]),
  validate,
], c.update);

router.post('/logo', logoUpload, c.uploadLogo);
router.delete('/logo', c.removeLogo);

module.exports = router;
