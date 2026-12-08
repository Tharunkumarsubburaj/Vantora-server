const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Food = require('../models/Food');
const Customer = require('../models/Customer');
const BusinessSettings = require('../models/BusinessSettings');
const ApiError = require('../utils/ApiError');
const { calculateBill, determineTaxType } = require('./gstService');
const { generateInvoiceNumber } = require('../utils/generateInvoiceNumber');
const { STATE_CODES, stateNameByCode } = require('../utils/indianStates');
const { toPaise, fromPaise } = require('../utils/currency');

/**
 * Creates a finalized invoice.
 * Security: userId always comes from the verified token. Food prices, GST rates and names are
 * re-read from the database; totals sent by the client are ignored and recalculated here.
 */
async function createBill(userId, payload) {
  const settings = await BusinessSettings.findOne({ userId });
  if (!settings) throw ApiError.badRequest('Business settings not found');

  // Duplicate protection: the client sends one idempotency key per bill-in-progress.
  const key = payload.idempotencyKey ? String(payload.idempotencyKey).slice(0, 80) : undefined;
  if (key) {
    const existing = await Bill.findOne({ userId, idempotencyKey: key });
    if (existing) return { bill: existing, duplicate: true };
  }

  // Resolve items against THIS user's catalog only.
  const foodIds = [...new Set(payload.items.map((i) => String(i.foodId)))];
  const foods = await Food.find({ _id: { $in: foodIds }, userId }).populate('categoryId', 'name');
  if (foods.length !== foodIds.length) throw ApiError.badRequest('One or more items do not exist in your menu');
  const foodMap = new Map(foods.map((f) => [f._id.toString(), f]));

  for (const f of foods) {
    if (!f.isAvailable) throw ApiError.badRequest(`"${f.name}" is currently unavailable`);
  }

  const gst = { enabled: settings.gst.enabled, priceMode: settings.gst.priceMode };

  // Place of supply defaults to the business state (intra-state) unless provided.
  const placeCode = payload.placeOfSupplyCode || payload.customer?.stateCode || settings.stateCode || '';
  if (placeCode && !STATE_CODES.has(placeCode)) throw ApiError.badRequest('Invalid place of supply');
  if (gst.enabled && !settings.stateCode) {
    throw ApiError.badRequest('Set your business state in Business Settings before generating GST invoices');
  }
  const taxType = determineTaxType({ gstEnabled: gst.enabled, businessStateCode: settings.stateCode, placeOfSupplyCode: placeCode });

  const lineInputs = payload.items.map((i) => {
    const food = foodMap.get(String(i.foodId));
    return {
      food,
      quantity: Number(i.quantity),
      // The merchant may override the unit price for a line; default is the catalog price.
      unitPrice: i.unitPrice !== undefined && i.unitPrice !== null && i.unitPrice !== '' ? Number(i.unitPrice) : food.price,
      gstRate: food.gstRate,
      discountType: i.discountType || 'none',
      discountValue: Number(i.discountValue) || 0,
    };
  });

  let calc;
  try {
    calc = calculateBill({
      items: lineInputs,
      gst,
      taxType,
      billDiscount: { type: payload.billDiscount?.type || 'none', value: Number(payload.billDiscount?.value) || 0 },
    });
  } catch (e) {
    throw ApiError.badRequest(e.message);
  }

  // Payment validation
  const finalAmount = calc.totals.finalAmount;
  const method = payload.payment?.method;
  const status = payload.payment?.status;
  let amountPaid = 0;
  if (status === 'paid') amountPaid = finalAmount;
  else if (status === 'partial') {
    amountPaid = Number(payload.payment?.amountPaid);
    if (!Number.isFinite(amountPaid) || amountPaid <= 0 || toPaise(amountPaid) >= toPaise(finalAmount)) {
      throw ApiError.badRequest('Partial payment must be more than 0 and less than the bill total');
    }
  }

  // Customer: verify ownership of an existing customer, or upsert by phone for this user.
  let customerId;
  const c = payload.customer || {};
  if (payload.customerId) {
    if (!mongoose.isValidObjectId(payload.customerId)) throw ApiError.badRequest('Invalid customer');
    const owned = await Customer.findOne({ _id: payload.customerId, userId });
    if (!owned) throw ApiError.badRequest('Customer not found');
    customerId = owned._id;
  } else if (payload.saveCustomer !== false && c.phone) {
    const found = await Customer.findOne({ userId, phone: c.phone });
    if (found) customerId = found._id;
    else {
      const created = await Customer.create({
        userId, name: c.name, phone: c.phone, email: c.email || '', address: c.address || '', gstin: c.gstin || '', stateCode: c.stateCode || '',
      });
      customerId = created._id;
    }
  }

  // Atomic sequence allocation: no two bills of the same user can ever receive the same number.
  const counter = await BusinessSettings.findOneAndUpdate({ userId }, { $inc: { nextInvoiceNumber: 1 } }, { new: false });
  const invoiceDate = new Date();
  const invoiceNumber = generateInvoiceNumber({
    prefix: settings.invoicePrefix, format: settings.invoiceFormat, sequence: counter.nextInvoiceNumber, date: invoiceDate,
  });

  const items = calc.items.map((ci, idx) => {
    const food = lineInputs[idx].food;
    return {
      foodId: food._id,
      name: food.name,
      category: food.categoryId?.name || '',
      hsnCode: food.hsnCode || '',
      ...ci,
    };
  });

  try {
    const bill = await Bill.create({
      userId,
      invoiceNumber,
      invoiceDate,
      idempotencyKey: key,
      business: {
        name: settings.businessName, logo: settings.logo, ownerName: settings.ownerName, phone: settings.phone,
        email: settings.email, address: settings.address, gstin: settings.gstin, state: settings.state,
        stateCode: settings.stateCode, footerMessage: settings.footerMessage,
      },
      customerId,
      customer: { name: c.name, phone: c.phone || '', email: c.email || '', address: c.address || '', gstin: c.gstin || '' },
      placeOfSupplyCode: placeCode || settings.stateCode || '',
      placeOfSupplyName: stateNameByCode(placeCode),
      taxType: calc.taxType,
      taxConfig: { gstEnabled: gst.enabled, priceMode: gst.priceMode },
      items,
      billDiscount: {
        type: payload.billDiscount?.type || 'none',
        value: Number(payload.billDiscount?.value) || 0,
        amount: calc.billDiscountAmount,
      },
      totals: calc.totals,
      payment: { method, status, amountPaid },
      notes: payload.notes || '',
    });
    return { bill, duplicate: false };
  } catch (err) {
    // Two simultaneous submits with the same key: return the one that won.
    if (err.code === 11000 && key) {
      const existing = await Bill.findOne({ userId, idempotencyKey: key });
      if (existing) return { bill: existing, duplicate: true };
    }
    throw err;
  }
}

module.exports = { createBill, fromPaise };
