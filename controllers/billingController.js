const Bill = require('../models/Bill');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { createBill } = require('../services/billingService');
const { streamInvoicePdf } = require('../services/invoiceService');
const { escapeRegex, parsePagination } = require('../utils/helpers');
const { dayStart, dayEnd } = require('../utils/dates');
const { toPaise } = require('../utils/currency');

// Every lookup is scoped by BOTH _id and the token's userId: a valid id from another tenant returns 404.
const findOwned = async (req) => {
  const bill = await Bill.findOne({ _id: req.params.id, userId: req.userId });
  if (!bill) throw ApiError.notFound('Invoice not found');
  return bill;
};

exports.create = asyncHandler(async (req, res) => {
  const { bill, duplicate } = await createBill(req.userId, req.body);
  res.status(duplicate ? 200 : 201).json({ success: true, duplicate, bill });
});

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { search, from, to, paymentStatus, paymentMethod, status, customerId } = req.query;
  const filter = { userId: req.userId };

  if (search) {
    const rx = new RegExp(escapeRegex(String(search).slice(0, 60)), 'i');
    filter.$or = [{ invoiceNumber: rx }, { 'customer.name': rx }, { 'customer.phone': rx }];
  }
  if (from || to) {
    filter.invoiceDate = {};
    if (from) filter.invoiceDate.$gte = dayStart(from);
    if (to) filter.invoiceDate.$lte = dayEnd(to);
  }
  if (['paid', 'unpaid', 'partial'].includes(paymentStatus)) filter['payment.status'] = paymentStatus;
  if (['cash', 'upi', 'card', 'other'].includes(paymentMethod)) filter['payment.method'] = paymentMethod;
  if (['active', 'void'].includes(status)) filter.status = status;
  if (customerId) filter.customerId = customerId;

  const [bills, total] = await Promise.all([
    Bill.find(filter).select('-items').sort({ invoiceDate: -1 }).skip(skip).limit(limit).lean(),
    Bill.countDocuments(filter),
  ]);
  res.json({ success: true, bills, pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 } });
});

exports.getOne = asyncHandler(async (req, res) => {
  res.json({ success: true, bill: await findOwned(req) });
});

exports.pdf = asyncHandler(async (req, res) => {
  const bill = await findOwned(req);
  const safeName = bill.invoiceNumber.replace(/[^A-Za-z0-9._-]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.inline === 'true' ? 'inline' : 'attachment'}; filename="${safeName}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  streamInvoicePdf(bill, res);
});

// Voiding keeps the invoice number and data for audit; it is excluded from sales totals.
exports.voidBill = asyncHandler(async (req, res) => {
  const bill = await findOwned(req);
  if (bill.status === 'void') throw ApiError.conflict('Invoice is already void');
  bill.status = 'void';
  bill.void = { reason: req.body.reason, voidedAt: new Date(), voidedBy: req.userId };
  await bill.save();
  res.json({ success: true, bill });
});

// Record a payment against an unpaid / partially paid invoice.
exports.updatePayment = asyncHandler(async (req, res) => {
  const bill = await findOwned(req);
  if (bill.status === 'void') throw ApiError.badRequest('Cannot change payment of a void invoice');
  const { status, method } = req.body;
  const finalAmount = bill.totals.finalAmount;
  let amountPaid;
  if (status === 'paid') amountPaid = finalAmount;
  else if (status === 'unpaid') amountPaid = 0;
  else {
    amountPaid = Number(req.body.amountPaid);
    if (!(amountPaid > 0) || toPaise(amountPaid) >= toPaise(finalAmount)) throw ApiError.badRequest('Partial payment must be more than 0 and less than the bill total');
  }
  bill.payment.status = status;
  bill.payment.amountPaid = amountPaid;
  if (method) bill.payment.method = method;
  await bill.save();
  res.json({ success: true, bill });
});
