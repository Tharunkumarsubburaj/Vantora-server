const router = require('express').Router();
const { body, param } = require('express-validator');
const c = require('../controllers/categoryController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validationMiddleware');

router.use(protect);

const id = param('id').isMongoId().withMessage('Invalid category id');
const fields = [
  body('name').trim().isLength({ min: 1, max: 60 }).withMessage('Category name is required (max 60 characters)'),
  body('description').optional().trim().isLength({ max: 200 }),
];

router.get('/', c.list);
router.post('/', [...fields, validate], c.create);
router.put('/:id', [id, ...fields, validate], c.update);
router.delete('/:id', [id, validate], c.remove);

module.exports = router;
