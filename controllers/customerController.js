const Customer = require('../models/Customer');
const Bill = require('../models/Bill');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, parsePagination } = require('../utils/helpers');

const pick = (b) => ({ name: b.name, phone: b.phone, email: b.email, address: b.address, gstin: b.gstin, stateCode: b.stateCode });

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 10, 100);
  const filter = { userId: req.userId };
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search).slice(0, 60)), 'i');
    filter.$or = [{ name: rx }, { phone: rx }, { email: rx }];
  }
  const [customers, total] = await Promise.all([
    Customer.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Customer.countDocuments(filter),
  ]);

  // total purchases per listed customer (active invoices only)
  const stats = await Bill.aggregate([
    { $match: { userId: req.userId, status: 'active', customerId: { $in: customers.map((c) => c._id) } } },
    { $group: { _id: '$customerId', total: { $sum: '$totals.finalAmount' }, count: { $sum: 1 } } },
  ]);
  const map = new Map(stats.map((s) => [String(s._id), s]));
  res.json({
    success: true,
    customers: customers.map((c) => ({ ...c, totalPurchases: map.get(String(c._id))?.total || 0, billCount: map.get(String(c._id))?.count || 0 })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

exports.getOne = asyncHandler(async (req, res) => {
  const customer = await Customer.findOne({ _id: req.params.id, userId: req.userId }).lean();
  if (!customer) throw ApiError.notFound('Customer not found');
  const [agg] = await Bill.aggregate([
    { $match: { userId: req.userId, customerId: customer._id, status: 'active' } },
    { $group: { _id: null, total: { $sum: '$totals.finalAmount' }, count: { $sum: 1 }, last: { $max: '$invoiceDate' } } },
  ]);
  const bills = await Bill.find({ userId: req.userId, customerId: customer._id }).select('-items').sort({ invoiceDate: -1 }).limit(50).lean();
  res.json({ success: true, customer, stats: { totalPurchases: agg?.total || 0, billCount: agg?.count || 0, lastVisit: agg?.last || null }, bills });
});

exports.create = asyncHandler(async (req, res) => {
  const customer = await Customer.create({ ...pick(req.body), userId: req.userId });
  res.status(201).json({ success: true, customer });
});

exports.update = asyncHandler(async (req, res) => {
  const customer = await Customer.findOneAndUpdate({ _id: req.params.id, userId: req.userId }, pick(req.body), { new: true, runValidators: true });
  if (!customer) throw ApiError.notFound('Customer not found');
  res.json({ success: true, customer });
});

exports.remove = asyncHandler(async (req, res) => {
  const customer = await Customer.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!customer) throw ApiError.notFound('Customer not found');
  // Invoices keep their own customer snapshot, so history is not lost.
  res.json({ success: true, message: 'Customer deleted' });
});
