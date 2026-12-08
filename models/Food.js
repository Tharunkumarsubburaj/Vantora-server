const mongoose = require('mongoose');

const foodSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: [true, 'Food name is required'], trim: true, maxlength: 100 },
    image: { type: String, default: '' },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: [true, 'Category is required'] },
    description: { type: String, trim: true, maxlength: 400, default: '' },
    price: { type: Number, required: [true, 'Price is required'], min: [0, 'Price cannot be negative'] },
    gstRate: { type: Number, required: true, min: 0, max: 100, default: 5 },
    hsnCode: { type: String, trim: true, maxlength: 10, default: '' },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

foodSchema.index({ userId: 1, categoryId: 1 });
foodSchema.index({ userId: 1, name: 1 });
foodSchema.index({ userId: 1, isAvailable: 1 });

module.exports = mongoose.model('Food', foodSchema);
