const mongoose = require('mongoose');

const orgSchema = new mongoose.Schema({
  name: { type: String, default: 'বাংলাবাজার ইসলাহুল মুসলিমীন ইসলামী সংগঠন' },
  tagline: { type: String, default: 'তোমরা নেককাজ ও তাকওয়ার কাজে একে অপরকে সহযোগিতা করো। আর পাপ ও সীমালঙ্ঘনের কাজে একে অপরকে সহযোগিতা করো না। — সূরা আল-মায়িদা, আয়াত: ২' },
  established: { type: String, default: '1984' },
  address: { type: String, default: '' },
  contact: { type: String, default: '' },
  contactPhone: { type: String, default: '' },
  heroImageUrl: { type: String, default: '' },
  ratePerShare: { type: Number, default: 0 },
  onetimeRatePerShare: { type: Number, default: 2000 },
  accountStartYear: { type: Number, default: 2025 },
  accountEndYear: { type: Number, default: 2026 },
  notices: { type: [String], default: [] },
  autoDueNoticeEnabled: { type: Boolean, default: true },
  adminPasswordHash: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Org', orgSchema);
