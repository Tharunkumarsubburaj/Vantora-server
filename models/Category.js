const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: [true, 'Category name is required'], trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 200, default: '' },
  },
  { timestamps: true }
);

// Category names are unique per user (case-insensitive), not globally.
categorySchema.index({ userId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

module.exports = mongoose.model('Category', categorySchema);
