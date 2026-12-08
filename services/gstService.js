const { toPaise, fromPaise } = require('../utils/currency');

/**
 * Central billing / GST calculation engine.
 *
 * All arithmetic is done in integer paise. Rounding happens per line, and the
 * bill-level discount is allocated across lines (largest line absorbs the rounding
 * remainder) so that the sum of the lines always equals the invoice totals.
 *
 * Input
 *  items:   [{ unitPrice, quantity, gstRate, discountType: 'none'|'percent'|'fixed', discountValue }]
 *  gst:     { enabled, priceMode: 'exclusive'|'inclusive' }
 *  taxType: 'intra' | 'inter'   (decided by comparing business state and place of supply)
 *  billDiscount: { type: 'none'|'percent'|'fixed', value }
 *
 * Output values are in rupees, rounded to 2 decimals.
 */

const roundDiv = (num, den) => Math.round(num / den);

function determineTaxType({ gstEnabled, businessStateCode, placeOfSupplyCode }) {
  if (!gstEnabled) return 'none';
  if (!businessStateCode || !placeOfSupplyCode) return 'intra';
  return businessStateCode === placeOfSupplyCode ? 'intra' : 'inter';
}

function discountPaise(base, type, value) {
  if (!type || type === 'none' || !value) return 0;
  if (type === 'percent') return Math.min(base, roundDiv(base * Math.round(value * 100), 10000));
  if (type === 'fixed') return Math.min(base, toPaise(value));
  return 0;
}

function validateDiscount(type, value, label) {
  if (!type || type === 'none') return;
  if (!['percent', 'fixed'].includes(type)) throw new Error(`${label}: invalid discount type`);
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label}: discount cannot be negative`);
  if (type === 'percent' && value > 100) throw new Error(`${label}: percentage discount cannot exceed 100`);
}

function calculateBill({ items, gst, taxType, billDiscount = { type: 'none', value: 0 } }) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('At least one item is required');
  validateDiscount(billDiscount.type, Number(billDiscount.value), 'Bill');

  // Pass 1: gross and item level discount
  const lines = items.map((it, idx) => {
    const unitPrice = Number(it.unitPrice);
    const quantity = Number(it.quantity);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error(`Item ${idx + 1}: invalid price`);
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error(`Item ${idx + 1}: quantity must be a whole number of at least 1`);
    const dType = it.discountType || 'none';
    const dValue = Number(it.discountValue) || 0;
    validateDiscount(dType, dValue, `Item ${idx + 1}`);

    const gross = toPaise(unitPrice) * quantity;
    const itemDisc = discountPaise(gross, dType, dValue);
    return { ...it, unitPrice, quantity, discountType: dType, discountValue: dValue, gross, itemDisc, net: gross - itemDisc };
  });

  // Pass 2: allocate the bill level discount across lines proportionally to net value
  const netSum = lines.reduce((s, l) => s + l.net, 0);
  const totalBillDisc = discountPaise(netSum, billDiscount.type, Number(billDiscount.value) || 0);
  let allocated = 0;
  const biggest = lines.reduce((bi, l, i, arr) => (l.net > arr[bi].net ? i : bi), 0);
  lines.forEach((l, i) => {
    l.billShare = netSum > 0 ? Math.floor((totalBillDisc * l.net) / netSum) : 0;
    allocated += l.billShare;
    if (i === lines.length - 1) l.__last = true;
  });
  lines[biggest].billShare += totalBillDisc - allocated; // remainder goes to the largest line
  lines.forEach((l) => { l.afterDisc = Math.max(l.net - l.billShare, 0); });

  // Pass 3: tax per line
  const gstEnabled = Boolean(gst.enabled) && taxType !== 'none';
  const inclusive = gst.priceMode === 'inclusive';

  const out = lines.map((l) => {
    const rate = gstEnabled ? Number(l.gstRate) || 0 : 0;
    let taxable;
    let tax;
    let total;
    if (rate === 0) {
      taxable = l.afterDisc; tax = 0; total = taxable;
    } else if (inclusive) {
      total = l.afterDisc;
      taxable = roundDiv(total * 100, 100 + rate);
      tax = total - taxable;
    } else {
      taxable = l.afterDisc;
      tax = roundDiv(taxable * rate, 100);
      total = taxable + tax;
    }
    let cgst = 0; let sgst = 0; let igst = 0;
    if (taxType === 'intra') { cgst = Math.floor(tax / 2); sgst = tax - cgst; }
    else if (taxType === 'inter') { igst = tax; }
    return { l, rate, taxable, tax, total, cgst, sgst, igst };
  });

  const sum = (fn) => out.reduce((s, o) => s + fn(o), 0);
  const grandTotal = sum((o) => o.total);
  const finalAmount = Math.round(grandTotal / 100) * 100; // round to nearest rupee
  const totals = {
    totalQuantity: sum((o) => o.l.quantity),
    grossAmount: fromPaise(sum((o) => o.l.gross)),
    itemDiscount: fromPaise(sum((o) => o.l.itemDisc)),
    billDiscount: fromPaise(totalBillDisc),
    totalDiscount: fromPaise(sum((o) => o.l.itemDisc) + totalBillDisc),
    taxableAmount: fromPaise(sum((o) => o.taxable)),
    cgst: fromPaise(sum((o) => o.cgst)),
    sgst: fromPaise(sum((o) => o.sgst)),
    igst: fromPaise(sum((o) => o.igst)),
    totalTax: fromPaise(sum((o) => o.tax)),
    grandTotal: fromPaise(grandTotal),
    roundOff: fromPaise(finalAmount - grandTotal),
    finalAmount: fromPaise(finalAmount),
  };

  const calcItems = out.map((o) => ({
    unitPrice: o.l.unitPrice,
    quantity: o.l.quantity,
    grossAmount: fromPaise(o.l.gross),
    discountType: o.l.discountType,
    discountValue: o.l.discountValue,
    itemDiscount: fromPaise(o.l.itemDisc),
    billDiscountShare: fromPaise(o.l.billShare),
    taxableValue: fromPaise(o.taxable),
    gstRate: o.rate,
    cgst: fromPaise(o.cgst),
    sgst: fromPaise(o.sgst),
    igst: fromPaise(o.igst),
    totalTax: fromPaise(o.tax),
    lineTotal: fromPaise(o.total),
  }));

  return { items: calcItems, totals, billDiscountAmount: fromPaise(totalBillDisc), taxType };
}

module.exports = { calculateBill, determineTaxType };
