const mongoose = require('mongoose');

const GST_RATES = [0, 5, 12, 18, 28];

const businessSettingsSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    businessName: { type: String, trim: true, maxlength: 120, default: '' },
    logo: { type: String, default: '' },
    ownerName: { type: String, trim: true, maxlength: 80, default: '' },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    email: { type: String, trim: true, lowercase: true, maxlength: 120, default: '' },
    address: { type: String, trim: true, maxlength: 400, default: '' },
    gstin: { type: String, trim: true, uppercase: true, default: '' },
    state: { type: String, trim: true, default: '' },
    stateCode: { type: String, trim: true, default: '' },

    invoicePrefix: { type: String, trim: true, uppercase: true, maxlength: 10, default: 'INV' },
    invoiceFormat: { type: String, trim: true, maxlength: 60, default: '{PREFIX}-{YYYY}-{SEQ}' },
    nextInvoiceNumber: { type: Number, default: 1, min: 1 },
    currency: { type: String, default: 'INR', enum: ['INR'] },
    footerMessage: { type: String, trim: true, maxlength: 300, default: 'Thank you for dining with us. Please visit again.' },

    gst: {
      enabled: { type: Boolean, default: true },
      defaultRate: { type: Number, default: 5, enum: GST_RATES },
      // 'exclusive': item price excludes GST and GST is added on top.
      // 'inclusive': item price already contains GST and is split out.
      priceMode: { type: String, enum: ['exclusive', 'inclusive'], default: 'exclusive' },
      allowedRates: { type: [Number], default: GST_RATES },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BusinessSettings', businessSettingsSchema);
module.exports.GST_RATES = GST_RATES;
