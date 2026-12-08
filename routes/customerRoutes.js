const router = require('express').Router();
const { body, param } = require('express-validator');
const c = require('../controllers/customerController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validationMiddleware');
const { STATE_CODES } = require('../utils/indianStates');

router.use(protect);

const id = param('id').isMongoId().withMessage('Invalid customer id');
const fields = [
  body('name').trim().isLength({ min: 1, max: 100 }).withMessage('Customer name is required'),
  body('phone').optional({ values: 'falsy' }).trim().matches(/^[0-9+\-\s]{7,15}$/).withMessage('Enter a valid phone number'),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Enter a valid email'),
  body('address').optional().trim().isLength({ max: 400 }),
  body('gstin').optional({ values: 'falsy' }).trim().toUpperCase().matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/).withMessage('Invalid GSTIN'),
  body('stateCode').optional({ values: 'falsy' }).custom((v) => STATE_CODES.has(v)).withMessage('Invalid state'),
];

router.get('/', c.list);
router.get('/:id', [id, validate], c.getOne);
router.post('/', [...fields, validate], c.create);
router.put('/:id', [id, ...fields, validate], c.update);
router.delete('/:id', [id, validate], c.remove);

module.exports = router;
