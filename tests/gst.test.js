const test = require('node:test');
const assert = require('node:assert');
const { calculateBill, determineTaxType } = require('../services/gstService');

const excl = { enabled: true, priceMode: 'exclusive' };

test('intra-state splits GST into CGST and SGST', () => {
  const r = calculateBill({ items: [{ unitPrice: 100, quantity: 2, gstRate: 5 }], gst: excl, taxType: 'intra' });
  assert.equal(r.totals.taxableAmount, 200);
  assert.equal(r.totals.cgst, 5);
  assert.equal(r.totals.sgst, 5);
  assert.equal(r.totals.igst, 0);
  assert.equal(r.totals.grandTotal, 210);
  assert.equal(r.totals.finalAmount, 210);
});

test('inter-state uses IGST only', () => {
  const r = calculateBill({ items: [{ unitPrice: 100, quantity: 1, gstRate: 18 }], gst: excl, taxType: 'inter' });
  assert.equal(r.totals.igst, 18);
  assert.equal(r.totals.cgst, 0);
  assert.equal(r.totals.grandTotal, 118);
});

test('item and bill discounts reduce taxable value before GST', () => {
  const r = calculateBill({
    items: [
      { unitPrice: 200, quantity: 1, gstRate: 5, discountType: 'percent', discountValue: 10 },
      { unitPrice: 100, quantity: 1, gstRate: 18 },
    ],
    gst: excl, taxType: 'intra', billDiscount: { type: 'fixed', value: 30 },
  });
  // net: 180 + 100 = 280, bill discount 30 -> taxable 250
  assert.equal(r.totals.taxableAmount, 250);
  assert.equal(r.totals.totalDiscount, 50);
  const lineSum = r.items.reduce((s, i) => s + i.lineTotal, 0);
  assert.equal(Math.round(lineSum * 100) / 100, r.totals.grandTotal);
});

test('inclusive pricing extracts GST from the price', () => {
  const r = calculateBill({ items: [{ unitPrice: 105, quantity: 1, gstRate: 5 }], gst: { enabled: true, priceMode: 'inclusive' }, taxType: 'intra' });
  assert.equal(r.totals.taxableAmount, 100);
  assert.equal(r.totals.totalTax, 5);
  assert.equal(r.totals.grandTotal, 105);
});

test('round off goes to nearest rupee', () => {
  const r = calculateBill({ items: [{ unitPrice: 99.5, quantity: 1, gstRate: 5 }], gst: excl, taxType: 'intra' });
  assert.equal(r.totals.grandTotal, 104.48);
  assert.equal(r.totals.finalAmount, 104);
  assert.equal(r.totals.roundOff, -0.48);
});

test('GST disabled gives zero tax', () => {
  const r = calculateBill({ items: [{ unitPrice: 100, quantity: 3, gstRate: 18 }], gst: { enabled: false, priceMode: 'exclusive' }, taxType: 'none' });
  assert.equal(r.totals.totalTax, 0);
  assert.equal(r.totals.grandTotal, 300);
});

test('rejects negative values and invalid discounts', () => {
  assert.throws(() => calculateBill({ items: [{ unitPrice: -1, quantity: 1, gstRate: 5 }], gst: excl, taxType: 'intra' }));
  assert.throws(() => calculateBill({ items: [{ unitPrice: 10, quantity: 0, gstRate: 5 }], gst: excl, taxType: 'intra' }));
  assert.throws(() => calculateBill({ items: [{ unitPrice: 10, quantity: 1, gstRate: 5, discountType: 'percent', discountValue: 120 }], gst: excl, taxType: 'intra' }));
  assert.throws(() => calculateBill({ items: [{ unitPrice: 10, quantity: 1, gstRate: 5 }], gst: excl, taxType: 'intra', billDiscount: { type: 'fixed', value: -5 } }));
});

test('fixed discount larger than total is capped, never negative', () => {
  const r = calculateBill({ items: [{ unitPrice: 50, quantity: 1, gstRate: 5 }], gst: excl, taxType: 'intra', billDiscount: { type: 'fixed', value: 500 } });
  assert.equal(r.totals.grandTotal, 0);
});

test('tax type is decided by state codes', () => {
  assert.equal(determineTaxType({ gstEnabled: true, businessStateCode: '33', placeOfSupplyCode: '33' }), 'intra');
  assert.equal(determineTaxType({ gstEnabled: true, businessStateCode: '33', placeOfSupplyCode: '29' }), 'inter');
  assert.equal(determineTaxType({ gstEnabled: false, businessStateCode: '33', placeOfSupplyCode: '29' }), 'none');
});
