const mongoose = require('mongoose');

// key examples: "2025-01" (মাসিক),
// "levy:<levyId>" (বিশেষ এককালীন চাঁদা)
const entrySchema = new mongoose.Schema({
  memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
  key: { type: String, required: true },
  date: { type: String, default: '' },
  amount: { type: Number, required: true },
  bookNo: { type: String, default: '' },
}, { timestamps: true });

entrySchema.index({ memberId: 1, key: 1 }, { unique: true });

module.exports = mongoose.model('Entry', entrySchema);
