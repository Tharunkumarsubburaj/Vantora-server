const router = require('express').Router();
const { body, param, query } = require('express-validator');
const c = require('../controllers/billingController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validationMiddleware');

router.use(protect);

const id = param('id').isMongoId().withMessage('Invalid invoice id');
const discountType = (f) => body(f).optional().isIn(['none', 'percent', 'fixed']).withMessage('Invalid discount type');

router.post('/', [
  body('customer.name').trim().isLength({ min: 1, max: 100 }).withMessage('Customer name is required'),
  body('customer.phone').optional({ values: 'falsy' }).trim().matches(/^[0-9+\-\s]{7,15}$/).withMessage('Enter a valid customer phone'),
  body('customer.email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Enter a valid customer email'),
  body('customer.gstin').optional({ values: 'falsy' }).trim().toUpperCase().matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/).withMessage('Invalid customer GSTIN'),
  body('customer.address').optional().trim().isLength({ max: 400 }),
  body('customerId').optional({ values: 'falsy' }).isMongoId(),
  body('items').isArray({ min: 1, max: 100 }).withMessage('Add at least one item'),
  body('items.*.foodId').isMongoId().withMessage('Invalid item'),
  body('items.*.quantity').isInt({ min: 1, max: 9999 }).withMessage('Quantity must be a whole number of at least 1'),
  body('items.*.unitPrice').optional({ values: 'null' }).isFloat({ min: 0 }).withMessage('Price cannot be negative'),
  discountType('items.*.discountType'),
  body('items.*.discountValue').optional().isFloat({ min: 0 }).withMessage('Discount cannot be negative'),
  discountType('billDiscount.type'),
  body('billDiscount.value').optional().isFloat({ min: 0 }).withMessage('Discount cannot be negative'),
  body('placeOfSupplyCode').optional({ values: 'falsy' }).matches(/^\d{2}$/).withMessage('Invalid place of supply'),
  body('payment.method').isIn(['cash', 'upi', 'card', 'other']).withMessage('Select a payment method'),
  body('payment.status').isIn(['paid', 'unpaid', 'partial']).withMessage('Select a payment status'),
  body('payment.amountPaid').optional().isFloat({ min: 0 }),
  body('notes').optional().isLength({ max: 300 }),
  body('idempotencyKey').optional().isString().isLength({ max: 80 }),
  validate,
], c.create);

router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('from').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Invalid from date'),
  query('to').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Invalid to date'),
  query('customerId').optional({ values: 'falsy' }).isMongoId(),
  validate,
], c.list);

router.get('/:id', [id, validate], c.getOne);
router.get('/:id/pdf', [id, validate], c.pdf);

router.post('/:id/void', [
  id,
  body('reason').trim().isLength({ min: 3, max: 200 }).withMessage('Provide a reason (3 to 200 characters)'),
  validate,
], c.voidBill);

router.patch('/:id/payment', [
  id,
  body('status').isIn(['paid', 'unpaid', 'partial']).withMessage('Invalid payment status'),
  body('method').optional().isIn(['cash', 'upi', 'card', 'other']),
  body('amountPaid').optional().isFloat({ min: 0 }),
  validate,
], c.updatePayment);

module.exports = router;
