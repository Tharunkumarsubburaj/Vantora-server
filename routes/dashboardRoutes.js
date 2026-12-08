const router = require('express').Router();
const { query } = require('express-validator');
const c = require('../controllers/dashboardController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validationMiddleware');

router.use(protect);

router.get('/', [
  query('range').optional().isIn(['today', 'yesterday', '7d', '30d', 'custom']).withMessage('Invalid range'),
  validate,
], c.overview);

module.exports = router;
