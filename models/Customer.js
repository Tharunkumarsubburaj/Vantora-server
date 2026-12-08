const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: [true, 'Customer name is required'], trim: true, maxlength: 100 },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    email: { type: String, trim: true, lowercase: true, maxlength: 120, default: '' },
    address: { type: String, trim: true, maxlength: 400, default: '' },
    gstin: { type: String, trim: true, uppercase: true, default: '' },
    stateCode: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

customerSchema.index({ userId: 1, name: 1 });
customerSchema.index({ userId: 1, phone: 1 });

module.exports = mongoose.model('Customer', customerSchema);
