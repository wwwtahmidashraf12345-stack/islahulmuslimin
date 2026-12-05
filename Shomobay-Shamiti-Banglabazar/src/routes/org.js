const router = require('express').Router();
const Org = require('../models/Org');
const requireAdmin = require('../middleware/auth');

function safe(orgDoc) {
  const obj = orgDoc.toObject();
  delete obj.adminPasswordHash;
  return obj;
}

router.get('/', async (req, res) => {
  let org = await Org.findOne();
  if (!org) org = await Org.create({});
  let changed = false;
  if (!org.tagline || org.tagline === 'আজকের সঞ্চয়, আগামীর শক্তি') {
    org.tagline = 'তোমরা নেককাজ ও তাকওয়ার কাজে একে অপরকে সহযোগিতা করো। আর পাপ ও সীমালঙ্ঘনের কাজে একে অপরকে সহযোগিতা করো না। — সূরা আল-মায়িদা, আয়াত: ২';
    changed = true;
  }
  if (!Number.isFinite(Number(org.accountStartYear)) || Number(org.accountStartYear) !== 2025) {
    org.accountStartYear = 2025;
    changed = true;
  }
  if (!Number.isFinite(Number(org.accountEndYear)) || Number(org.accountEndYear) < 2025) {
    org.accountEndYear = Math.max(2025, new Date().getFullYear());
    changed = true;
  }
  if (changed) await org.save();
  res.json(safe(org));
});

router.put('/', requireAdmin, async (req, res) => {
  let org = await Org.findOne();
  if (!org) org = new Org();
  const fields = ['name', 'tagline', 'established', 'address', 'contact', 'contactPhone',
    'heroImageUrl', 'ratePerShare', 'onetimeRatePerShare', 'autoDueNoticeEnabled',
    'accountStartYear', 'accountEndYear'];
  fields.forEach(f => { if (req.body[f] !== undefined) org[f] = req.body[f]; });
  if (req.body.notices !== undefined) {
    if (!Array.isArray(req.body.notices) || req.body.notices.some(notice => typeof notice !== 'string')) {
      return res.status(400).json({ error: 'নোটিশের তালিকা সঠিক নয়' });
    }
    org.notices = req.body.notices.map(notice => notice.trim()).filter(Boolean);
  }
  if (req.body.accountStartYear !== undefined) org.accountStartYear = 2025;
  if (req.body.accountEndYear !== undefined) {
    const endYear = Number(req.body.accountEndYear);
    org.accountEndYear = Number.isFinite(endYear)
      ? Math.max(2025, Math.min(endYear, 2100))
      : 2025;
  }
  await org.save();
  res.json(safe(org));
});

module.exports = router;
