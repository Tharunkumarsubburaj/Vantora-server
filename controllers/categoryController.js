const Category = require('../models/Category');
const Food = require('../models/Food');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

exports.list = asyncHandler(async (req, res) => {
  const categories = await Category.find({ userId: req.userId }).sort({ name: 1 }).lean();
  const counts = await Food.aggregate([{ $match: { userId: req.userId } }, { $group: { _id: '$categoryId', count: { $sum: 1 } } }]);
  const map = new Map(counts.map((c) => [String(c._id), c.count]));
  res.json({ success: true, categories: categories.map((c) => ({ ...c, foodCount: map.get(String(c._id)) || 0 })) });
});

exports.create = asyncHandler(async (req, res) => {
  const category = await Category.create({ userId: req.userId, name: req.body.name, description: req.body.description });
  res.status(201).json({ success: true, category });
});

exports.update = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ _id: req.params.id, userId: req.userId });
  if (!category) throw ApiError.notFound('Category not found');
  if (req.body.name !== undefined) category.name = req.body.name;
  if (req.body.description !== undefined) category.description = req.body.description;
  await category.save();
  res.json({ success: true, category });
});

exports.remove = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ _id: req.params.id, userId: req.userId });
  if (!category) throw ApiError.notFound('Category not found');
  const inUse = await Food.countDocuments({ userId: req.userId, categoryId: category._id });
  if (inUse > 0) throw ApiError.conflict(`This category has ${inUse} food item(s). Move or delete them first.`);
  await category.deleteOne();
  res.json({ success: true, message: 'Category deleted' });
});
