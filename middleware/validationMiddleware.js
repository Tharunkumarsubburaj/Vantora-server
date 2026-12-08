const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

// Place after express-validator rule arrays.
const validate = (req, _res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const details = result.array().map((e) => ({ field: e.path, message: e.msg }));
  return next(ApiError.badRequest(details[0].message, details));
};

module.exports = { validate };
