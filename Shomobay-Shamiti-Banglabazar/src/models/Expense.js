const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  date: { type: String, default: '' },
  desc: { type: String, default: '' },
  amount: { type: Number, required: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, default: null },
  projectName: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Expense', expenseSchema);
