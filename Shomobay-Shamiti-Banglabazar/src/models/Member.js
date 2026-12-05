const mongoose = require('mongoose');

const memberSchema = new mongoose.Schema({
  name: { type: String, default: '' },
  photoUrl: { type: String, default: '' },
  memberType: { type: String, enum: ['student', 'teacher'], default: 'student' },
  phone: { type: String, default: '' },
  address: { type: String, default: '' },
  shares: { type: Number, default: 0 },
  memberNo: { type: Number, required: true },
}, { timestamps: true });

module.exports = mongoose.model('Member', memberSchema);
