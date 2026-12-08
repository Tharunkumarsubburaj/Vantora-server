const Food = require('../models/Food');
const Category = require('../models/Category');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, parsePagination } = require('../utils/helpers');
const { removeUpload } = require('../utils/fileUtils');

// A category id from the request must belong to the same user (prevents cross-tenant references).
async function assertOwnCategory(userId, categoryId) {
  const ok = await Category.exists({ _id: categoryId, userId });
  if (!ok) throw ApiError.badRequest('Selected category does not exist');
}

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 12, 200);
  const { search, categoryId, available } = req.query;
  const filter = { userId: req.userId };
  if (search) filter.name = new RegExp(escapeRegex(String(search).slice(0, 60)), 'i');
  if (categoryId) filter.categoryId = categoryId;
  if (available === 'true') filter.isAvailable = true;
  if (available === 'false') filter.isAvailable = false;

  const [foods, total] = await Promise.all([
    Food.find(filter).populate('categoryId', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Food.countDocuments(filter),
  ]);
  res.json({ success: true, foods, pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 } });
});

exports.create = asyncHandler(async (req, res) => {
  try {
    await assertOwnCategory(req.userId, req.body.categoryId);
    const food = await Food.create({
      userId: req.userId,
      name: req.body.name,
      categoryId: req.body.categoryId,
      description: req.body.description,
      price: req.body.price,
      gstRate: req.body.gstRate,
      hsnCode: req.body.hsnCode,
      isAvailable: req.body.isAvailable === undefined ? true : String(req.body.isAvailable) === 'true',
      image: req.file ? req.file.publicPath : '',
    });
    res.status(201).json({ success: true, food: await food.populate('categoryId', 'name') });
  } catch (e) {
    if (req.file) removeUpload(req.file.publicPath);
    throw e;
  }
});

exports.update = asyncHandler(async (req, res) => {
  try {
    const food = await Food.findOne({ _id: req.params.id, userId: req.userId });
    if (!food) throw ApiError.notFound('Food item not found');
    if (req.body.categoryId) await assertOwnCategory(req.userId, req.body.categoryId);

    ['name', 'categoryId', 'description', 'price', 'gstRate', 'hsnCode'].forEach((k) => {
      if (req.body[k] !== undefined) food[k] = req.body[k];
    });
    if (req.body.isAvailable !== undefined) food.isAvailable = String(req.body.isAvailable) === 'true';

    const oldImage = food.image;
    if (req.file) food.image = req.file.publicPath;
    else if (String(req.body.removeImage) === 'true') food.image = '';

    await food.save();
    if (oldImage && oldImage !== food.image) removeUpload(oldImage);
    res.json({ success: true, food: await food.populate('categoryId', 'name') });
  } catch (e) {
    if (req.file) removeUpload(req.file.publicPath);
    throw e;
  }
});

exports.toggle = asyncHandler(async (req, res) => {
  const food = await Food.findOne({ _id: req.params.id, userId: req.userId });
  if (!food) throw ApiError.notFound('Food item not found');
  food.isAvailable = !food.isAvailable;
  await food.save();
  res.json({ success: true, food: await food.populate('categoryId', 'name') });
});

exports.remove = asyncHandler(async (req, res) => {
  const food = await Food.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!food) throw ApiError.notFound('Food item not found');
  removeUpload(food.image); // existing invoices keep their own snapshot, so deleting is safe
  res.json({ success: true, message: 'Food item deleted' });
});
