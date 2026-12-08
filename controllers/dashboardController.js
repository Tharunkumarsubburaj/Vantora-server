const Bill = require('../models/Bill');
const Food = require('../models/Food');
const Customer = require('../models/Customer');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { dayStart, dayEnd, localDateStr, tzString, isDateStr } = require('../utils/dates');

function resolveRange(q) {
  const today = localDateStr(0);
  switch (q.range) {
    case 'yesterday': return { from: localDateStr(-1), to: localDateStr(-1) };
    case '7d': return { from: localDateStr(-6), to: today };
    case '30d': return { from: localDateStr(-29), to: today };
    case 'custom':
      if (!isDateStr(q.from) || !isDateStr(q.to)) throw ApiError.badRequest('Choose a valid start and end date');
      if (q.from > q.to) throw ApiError.badRequest('Start date must be before end date');
      return { from: q.from, to: q.to };
    default: return { from: today, to: today };
  }
}

const tz = tzString();
const sumStage = { $sum: '$totals.finalAmount' };

exports.overview = asyncHandler(async (req, res) => {
  const userId = req.userId;
  const range = resolveRange(req.query);
  const rangeStart = dayStart(range.from);
  const rangeEnd = dayEnd(range.to);
  const todayStart = dayStart(localDateStr(0));
  const todayEnd = dayEnd(localDateStr(0));
  const active = { userId, status: 'active' };

  const weeksFrom = dayStart(localDateStr(-7 * 8 + 1));
  const monthsFrom = dayStart(`${localDateStr(0).slice(0, 8)}01`);
  monthsFrom.setUTCMonth(monthsFrom.getUTCMonth() - 11);

  const [totals, todayAgg, pending, foodCount, customerCount, daily, weekly, monthly, byCategory] = await Promise.all([
    Bill.aggregate([{ $match: { ...active, invoiceDate: { $gte: rangeStart, $lte: rangeEnd } } }, { $group: { _id: null, sales: sumStage, bills: { $sum: 1 } } }]),
    Bill.aggregate([{ $match: { ...active, invoiceDate: { $gte: todayStart, $lte: todayEnd } } }, { $group: { _id: null, sales: sumStage } }]),
    Bill.countDocuments({ ...active, 'payment.status': { $in: ['unpaid', 'partial'] }, invoiceDate: { $gte: rangeStart, $lte: rangeEnd } }),
    Food.countDocuments({ userId }),
    Customer.countDocuments({ userId }),
    Bill.aggregate([
      { $match: { ...active, invoiceDate: { $gte: rangeStart, $lte: rangeEnd } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$invoiceDate', timezone: tz } }, sales: sumStage, bills: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Bill.aggregate([
      { $match: { ...active, invoiceDate: { $gte: weeksFrom } } },
      { $group: { _id: { $dateToString: { format: '%G-W%V', date: '$invoiceDate', timezone: tz } }, sales: sumStage, bills: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Bill.aggregate([
      { $match: { ...active, invoiceDate: { $gte: monthsFrom } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$invoiceDate', timezone: tz } }, sales: sumStage, bills: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Bill.aggregate([
      { $match: { ...active, invoiceDate: { $gte: rangeStart, $lte: rangeEnd } } },
      { $unwind: '$items' },
      { $group: { _id: { $ifNull: [{ $cond: [{ $eq: ['$items.category', ''] }, null, '$items.category'] }, 'Uncategorised'] }, sales: { $sum: '$items.lineTotal' }, quantity: { $sum: '$items.quantity' } } },
      { $sort: { sales: -1 } },
      { $limit: 12 },
    ]),
  ]);

  const r2 = (n) => Math.round((n || 0) * 100) / 100;
  const fill = (rows) => rows.map((r) => ({ label: r._id, sales: r2(r.sales), bills: r.bills }));

  res.json({
    success: true,
    range,
    cards: {
      totalSales: r2(totals[0]?.sales),
      todaySales: r2(todayAgg[0]?.sales),
      totalBills: totals[0]?.bills || 0,
      pendingBills: pending,
      totalFoodItems: foodCount,
      totalCustomers: customerCount,
    },
    charts: {
      daily: fill(daily),
      weekly: fill(weekly),
      monthly: fill(monthly),
      byCategory: byCategory.map((c) => ({ label: c._id, sales: r2(c.sales), quantity: c.quantity })),
    },
  });
});
