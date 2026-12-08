const router = require('express').Router();
const { body, param, query } = require('express-validator');
const c = require('../controllers/foodController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validationMiddleware');
const { foodUpload } = require('../middleware/uploadMiddleware');

router.use(protect);

const id = param('id').isMongoId().withMessage('Invalid food id');
const GST = [0, 5, 12, 18, 28];

// multipart body is parsed by multer first, then validated
const rules = (partial = false) => {
  const opt = (chain) => (partial ? chain.optional() : chain);
  return [
    opt(body('name').trim().isLength({ min: 1, max: 100 })).withMessage('Food name is required (max 100 characters)'),
    opt(body('categoryId').isMongoId()).withMessage('Select a category'),
    opt(body('price').isFloat({ min: 0, max: 1000000 })).withMessage('Price must be 0 or more'),
    opt(body('gstRate').isIn(GST.map(String))).withMessage(`GST rate must be one of ${GST.join(', ')}`),
    body('description').optional().trim().isLength({ max: 400 }),
    body('hsnCode').optional({ values: 'falsy' }).trim().matches(/^[0-9]{4,8}$/).withMessage('HSN/SAC must be 4 to 8 digits'),
  ];
};

router.get('/', [
  query('categoryId').optional({ values: 'falsy' }).isMongoId(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 200 }),
  validate,
], c.list);
router.post('/', foodUpload, [...rules(false), validate], c.create);
router.put('/:id', foodUpload, [id, ...rules(true), validate], c.update);
router.patch('/:id/availability', [id, validate], c.toggle);
router.delete('/:id', [id, validate], c.remove);

module.exports = router;
