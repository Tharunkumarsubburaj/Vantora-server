const mongoose = require('mongoose');

const { Schema } = mongoose;

// Every line is a frozen snapshot: later edits to the Food document never change a saved invoice.
const itemSchema = new Schema(
  {
    foodId: { type: Schema.Types.ObjectId, ref: 'Food' },
    name: { type: String, required: true },
    category: { type: String, default: '' },
    hsnCode: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    grossAmount: { type: Number, required: true },
    discountType: { type: String, enum: ['none', 'percent', 'fixed'], default: 'none' },
    discountValue: { type: Number, default: 0 },
    itemDiscount: { type: Number, default: 0 },
    billDiscountShare: { type: Number, default: 0 },
    taxableValue: { type: Number, required: true },
    gstRate: { type: Number, required: true },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    igst: { type: Number, default: 0 },
    totalTax: { type: Number, default: 0 },
    lineTotal: { type: Number, required: true },
  },
  { _id: false }
);

const billSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    invoiceNumber: { type: String, required: true },
    invoiceDate: { type: Date, default: Date.now },
    idempotencyKey: { type: String },

    business: {
      name: String,
      logo: String,
      ownerName: String,
      phone: String,
      email: String,
      address: String,
      gstin: String,
      state: String,
      stateCode: String,
      footerMessage: String,
    },

    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    customer: {
      name: { type: String, required: true },
      phone: String,
      email: String,
      address: String,
      gstin: String,
    },

    placeOfSupplyCode: { type: String, required: true },
    placeOfSupplyName: { type: String, default: '' },
    taxType: { type: String, enum: ['intra', 'inter', 'none'], required: true },

    taxConfig: {
      gstEnabled: Boolean,
      priceMode: { type: String, enum: ['exclusive', 'inclusive'] },
    },

    items: { type: [itemSchema], validate: [(v) => v.length > 0, 'A bill needs at least one item'] },

    billDiscount: {
      type: { type: String, enum: ['none', 'percent', 'fixed'], default: 'none' },
      value: { type: Number, default: 0 },
      amount: { type: Number, default: 0 },
    },

    totals: {
      totalQuantity: Number,
      grossAmount: Number,
      itemDiscount: Number,
      billDiscount: Number,
      totalDiscount: Number,
      taxableAmount: Number,
      cgst: Number,
      sgst: Number,
      igst: Number,
      totalTax: Number,
      grandTotal: Number,
      roundOff: Number,
      finalAmount: Number,
    },

    payment: {
      method: { type: String, enum: ['cash', 'upi', 'card', 'other'], required: true },
      status: { type: String, enum: ['paid', 'unpaid', 'partial'], required: true },
      amountPaid: { type: Number, default: 0, min: 0 },
    },

    notes: { type: String, maxlength: 300, default: '' },

    status: { type: String, enum: ['active', 'void'], default: 'active' },
    void: {
      reason: String,
      voidedAt: Date,
      voidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    },
  },
  { timestamps: true }
);

billSchema.index({ userId: 1, invoiceNumber: 1 }, { unique: true });
billSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
billSchema.index({ userId: 1, invoiceDate: -1 });
billSchema.index({ userId: 1, 'payment.status': 1 });
billSchema.index({ userId: 1, customerId: 1 });
billSchema.index({ userId: 1, 'customer.name': 1 });

module.exports = mongoose.model('Bill', billSchema);
