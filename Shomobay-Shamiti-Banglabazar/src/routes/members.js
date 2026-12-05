const router = require('express').Router();
const multer = require('multer');
const Member = require('../models/Member');
const Entry = require('../models/Entry');
const Levy = require('../models/Levy');
const Org = require('../models/Org');
const requireAdmin = require('../middleware/auth');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {pathToFileURL} = require('url');
const {execFile} = require('child_process');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!/^image\/(jpeg|png|gif|webp)$/.test(file.mimetype)) {
      cb(new Error('শুধু JPG, PNG, GIF বা WebP ছবি আপলোড করুন'));
      return;
    }
    cb(null, true);
  },
});

router.get('/', async (req, res) => {
  res.json(await Member.find().sort({ memberNo: 1 }));
});

router.post('/', requireAdmin, async (req, res) => {
  const last = await Member.findOne().sort({ memberNo: -1 });
  const memberNo = (last ? last.memberNo : 0) + 1;
  const m = await Member.create({
    name: (req.body.name || '').trim(),
    photoUrl: (req.body.photoUrl || '').trim(),
    memberType: req.body.memberType === 'teacher' ? 'teacher' : 'student',
    phone: (req.body.phone || '').trim(),
    address: (req.body.address || '').trim(),
    shares: Number(req.body.shares) || 0,
    memberNo,
  });
  res.json(m);
});

// একসাথে অনেকজন যোগ করা (bulk add) — প্রতি লাইনে একটি নাম
router.post('/bulk', requireAdmin, async (req, res) => {
  const names = Array.isArray(req.body.names) ? req.body.names.map(n => String(n).trim()).filter(Boolean) : [];
  if (!names.length) return res.status(400).json({ error: 'কমপক্ষে একটি নাম দিন' });
  const last = await Member.findOne().sort({ memberNo: -1 });
  let n = (last ? last.memberNo : 0) + 1;
  const docs = names.map(name => ({
    name,
    memberType: req.body.memberType === 'teacher' ? 'teacher' : 'student',
    phone: '',
    address: '',
    shares: 1,
    memberNo: n++,
  }));
  const created = await Member.insertMany(docs);
  res.json(created);
});

router.put('/:id', requireAdmin, async (req, res) => {
  const update = {};
  const fields = ['name', 'photoUrl', 'phone', 'address', 'shares', 'memberType'];
  fields.forEach(f => { if (req.body[f] !== undefined) update[f] = req.body[f]; });
  if (update.memberType !== undefined) {
    update.memberType = update.memberType === 'teacher' ? 'teacher' : 'student';
  }
  if (update.photoUrl !== undefined) update.photoUrl = String(update.photoUrl).trim();
  const oldMember = await Member.findById(req.params.id);
  if (!oldMember) return res.status(404).json({ error: 'সদস্য খুঁজে পাওয়া যায়নি' });
  const m = await Member.findByIdAndUpdate(req.params.id, update, { new: true });
  if (!m) return res.status(404).json({ error: 'সদস্য খুঁজে পাওয়া যায়নি' });
  res.json(m);
});

router.post('/:id/photo', requireAdmin, upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'ছবির ফাইল দিন' });
  const m = await Member.findById(req.params.id);
  if (!m) {
    return res.status(404).json({ error: 'সদস্য খুঁজে পাওয়া যায়নি' });
  }
  m.photoUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  await m.save();
  res.json(m);
});

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'ছবির আকার ৪ MB-এর বেশি হবে না' });
  }
  if (err) return res.status(400).json({ error: err.message || 'ছবি আপলোড করা যায়নি' });
  next();
});

router.delete('/:id', requireAdmin, async (req, res) => {
  await Member.findByIdAndDelete(req.params.id);
  await Entry.deleteMany({ memberId: req.params.id });
  res.json({ ok: true });
});

router.get('/:id/pdf', async (req, res) => {
  try {
    const [member, entries, levies, org] = await Promise.all([
      Member.findById(req.params.id),
      Entry.find({ memberId: req.params.id }),
      Levy.find(),
      Org.findOne(),
    ]);
    if (!member) return res.status(404).json({ error: 'সদস্য খুঁজে পাওয়া যায়নি' });

    const entryMap = {};
    let actual = 0;
    entries.forEach(entry => {
      entryMap[entry.key] = entry;
      actual += Number(entry.amount || 0);
    });
    const now = new Date();
    let currentYear = now.getFullYear();
    let currentMonth = now.getMonth() + 1;
    const endYear = org && Number(org.accountEndYear) >= 2025
      ? Math.min(Number(org.accountEndYear), 2100)
      : Math.max(2025, currentYear);
    if (currentYear > endYear) {
      currentYear = endYear;
      currentMonth = 12;
    }
    const elapsedRegular = currentYear < 2025 ? 0 : (currentYear - 2025) * 12 + currentMonth;
    const monthNames = ['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'];
    const printableEndYear = Math.min(endYear, currentYear);
    const yearsHtml = [];
    for (let year = 2025; year <= printableEndYear; year++) {
      const months = monthNames.map((name, index) => ({ key: `${year}-${String(index+1).padStart(2,'0')}`, label: `${name} ${year}` }));
      const columnSize = Math.ceil(months.length / 3);
      const columns = [0,1,2].map(index => {
        const rows = months.slice(index*columnSize, (index+1)*columnSize).map(month => {
          const entry = entryMap[month.key];
          const amount = entry
            ? '৳'+Number(entry.amount).toLocaleString('en-IN')+(entry.bookNo ? '<small>বই/রশিদ: '+String(entry.bookNo).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))+'</small>' : '')
            : (year < currentYear || (year === currentYear && (() => { const match=/-(\d{2})$/.exec(month.key); return match ? Number(match[1]) <= currentMonth : false; })()))
              ? '<i>বকেয়া</i>'
              : '<span>এখনো আসেনি</span>';
          return `<div class="month"><span>${month.label}</span><b>${amount}</b></div>`;
        }).join('');
        return `<div class="column">${rows}</div>`;
      }).join('');
      const accent = ({2025:'#1F4738',2026:'#8B2E2E',2027:'#4B6478',2028:'#6B7A3A',2029:'#6B3F5C',2030:'#2E6B66'})[year] || '#16332B';
      yearsHtml.push(`<div class="year" style="border-left:5px solid ${accent}">${year} বছর</div><div class="grid">${columns}</div>`);
    }

    const levyHtml = levies.map(levy => {
      const entry = entryMap['levy:'+levy._id];
      const amount = entry
        ? '৳'+Number(entry.amount).toLocaleString('en-IN')+(entry.bookNo ? '<small>বই/রশিদ: '+String(entry.bookNo).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))+'</small>' : '')
        : '<i>বকেয়া</i>';
      return `<div class="month"><span>${levy.title}</span><b>${amount}</b></div>`;
    }).join('');
    const shares = Number(member.shares || 0);
    const regularRate = member.memberType === 'teacher' ? 100 : 50;
    const levyExpected = levies.reduce((sum, levy) => sum + Number(levy.amount || 0), 0);
    const expected = regularRate * elapsedRegular + shares * levyExpected;
    const due = Math.max(0, expected - actual);
    const safeName = (member.name || 'সদস্য').replace(/[<>:"/\\|?*\x00-\x1F]/g,' ').trim();
    const fontDir = path.join(__dirname,'..','..','public','fonts');
    const regularFontUrl = pathToFileURL(path.join(fontDir,'NotoSerifBengali-Regular.ttf')).href;
    const semiFontUrl = pathToFileURL(path.join(fontDir,'NotoSerifBengali-SemiBold.ttf')).href;
    const boldFontUrl = pathToFileURL(path.join(fontDir,'NotoSerifBengali-Bold.ttf')).href;

    const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><style>
      @page{size:A4 portrait;margin:8mm}@font-face{font-family:'Noto Serif Bengali';src:url('${regularFontUrl}') format('truetype');font-weight:400}@font-face{font-family:'Noto Serif Bengali';src:url('${semiFontUrl}') format('truetype');font-weight:600}@font-face{font-family:'Noto Serif Bengali';src:url('${boldFontUrl}') format('truetype');font-weight:700 900}*{box-sizing:border-box}body{margin:0;background:#fff;color:#000;font-family:'Noto Serif Bengali','Noto Sans Bengali','Vrinda',serif;font-size:10.5px}
      .sheet{display:flex;flex-direction:column;width:194mm;height:281mm;overflow:hidden;padding:6mm;border:1px solid #222;page-break-after:avoid;break-inside:avoid}.org{text-align:center;font-size:24px;font-weight:900;margin-bottom:1mm;line-height:1.15}.address{text-align:center;font-size:10.5px;font-weight:600;margin:0 0 2.5mm;border:0;padding:0}.title{text-align:center;font-size:12.5px;margin:1.5mm 0 2mm;border-bottom:2px solid #222;padding-bottom:2mm}
      .member{display:grid;grid-template-columns:1.3fr .7fr 1fr;border:1px solid #555;margin-bottom:3mm;gap:2mm 0}.member div{padding:2.5mm 3mm;border-right:1px solid #aaa}.member div:nth-child(3n){border-right:0}
      .summary{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid #555;margin-bottom:3mm}.summary div{text-align:center;padding:2.5mm 2mm;border-right:1px solid #aaa}.summary div:last-child{border-right:0}.summary b{display:block;font-size:12.5px;margin-top:1mm}
      .year{background:#16332B;color:#fff;padding:.8mm 7px;font-weight:800;font-size:10.5px;margin:.6mm 0 0;border:1px solid #000;border-bottom:0;border-radius:3px 3px 0 0}
      .grid{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #000;border-top:0;gap:0}.column{border-right:1px solid #777;padding:1.2mm}.column:last-child{border-right:0}
      .month{display:grid;grid-template-columns:minmax(0,1fr) max-content;align-items:center;gap:3px;border-bottom:1px dotted #777;padding:1.2mm 0;font-size:9.8px}.month b{display:flex;flex-direction:column;align-items:flex-end;font-weight:800;text-align:right}.month small{font-size:8px;font-weight:600;margin-top:.5mm}.month i{color:#8B2E2E}
      .footer{display:flex;justify-content:space-between;margin-top:auto;padding:4mm 0 1mm;border-top:1px solid #555;font-size:11.5px}
    </style></head><body><div class="sheet">
      <div class="org">${org && org.name ? org.name : 'বাংলাবাজার ইসলাহুল মুসলিমীন ইসলামী সংগঠন'}</div>
      <div class="address">বাংলাবাজার , মুন্সিগঞ্জ সদর</div>
      <div class="title">সদস্য হিসাব বিবরণী</div>
      <div class="member">
        <div style="font-size:15px;font-weight:900"><b>নাম:</b> ${member.name || '—'}</div><div><b>সদস্য নং:</b> ${member.memberNo}</div><div><b>শেয়ার:</b> ${shares}</div>
      </div>
      <div class="summary">
        <div>মোট নির্ধারিত<b>৳${expected.toLocaleString('en-IN')}</b></div><div>মোট জমা<b>৳${actual.toLocaleString('en-IN')}</b></div>
        <div>মোট বকেয়া<b>৳${due.toLocaleString('en-IN')}</b></div><div>প্রিন্ট তারিখ<b>${now.toLocaleDateString('bn-BD')}</b></div>
      </div>
      ${levies.length ? '<div class="year" style="margin-top:.6mm;padding:.8mm 7px">বিশেষ এককালীন চাঁদা</div><div class="grid" style="min-height:8mm"><div class="column">'+levyHtml+'</div><div class="column"></div><div class="column"></div></div>' : ''}
      ${yearsHtml.join('')}
      <div class="footer"><span>সদস্যের স্বাক্ষর</span><span>কর্তৃপক্ষের স্বাক্ষর</span></div>
    </div></body></html>`;

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'samity-pdf-'));
    const htmlPath = path.join(tempDir, 'member.html');
    const pdfPath = path.join(tempDir, 'member.pdf');
    fs.writeFileSync(htmlPath, html, 'utf8');
    const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    await new Promise((resolve, reject) => {
      execFile(chrome, ['--headless','--disable-gpu','--no-sandbox','--print-to-pdf='+pdfPath,'--print-to-pdf-no-header',htmlPath], {timeout:60000}, error => error ? reject(error) : resolve());
    });
    res.download(pdfPath, `সদস্য-${member.memberNo}-${safeName}-হিসাব.pdf`, () => {
      fs.rmSync(tempDir, {recursive:true, force:true});
    });
  } catch (error) {
    res.status(500).json({ error: 'PDF তৈরি করা যায়নি: '+error.message });
  }
});

// এই সদস্যের সব জমার এন্ট্রি (মাসিক + এককালীন + লেভি), key -> {date, amount, bookNo} আকারে
router.get('/:id/entries', async (req, res) => {
  const entries = await Entry.find({ memberId: req.params.id });
  const map = {};
  entries.forEach(e => { map[e.key] = { date: e.date, amount: e.amount, bookNo: e.bookNo }; });
  res.json(map);
});

router.post('/:id/entries/bulk', requireAdmin, async (req, res) => {
  const keys = req.body.keys;
  const amount = Number(req.body.amount);
  const date = String(req.body.date || '');
  if (!Array.isArray(keys) || !keys.length || keys.some(key => typeof key !== 'string')) {
    return res.status(400).json({ error: 'কমপক্ষে একটি মাস নির্বাচন করুন' });
  }
  if (new Set(keys).size !== keys.length) {
    return res.status(400).json({ error: 'একই মাস একাধিকবার নির্বাচন করা যাবে না' });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'সঠিক পরিমাণ দিন' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'সঠিক তারিখ দিন' });
  }
  const now = new Date();
  const org = await Org.findOne();
  const configuredEndYear = org && Number(org.accountEndYear) >= 2025
    ? Math.min(Number(org.accountEndYear), 2100)
    : Math.max(2025, now.getFullYear());
  const latestYear = Math.min(now.getFullYear(), configuredEndYear);
  const latestMonth = now.getFullYear() > configuredEndYear ? 12 : now.getMonth() + 1;
  const invalidMonth = keys.some(key => {
    const match = /^(\d{4})-(\d{2})$/.exec(key);
    if (!match) return true;
    const year = Number(match[1]);
    const month = Number(match[2]);
    return month < 1 || month > 12 || year < 2025 || year > latestYear
      || (year === latestYear && month > latestMonth);
  });
  if (invalidMonth) return res.status(400).json({ error: 'নির্বাচিত মাসের হিসাব করা যাবে না' });
  if (!await Member.exists({ _id: req.params.id })) {
    return res.status(404).json({ error: 'সদস্য খুঁজে পাওয়া যায়নি' });
  }
  const existing = await Entry.find({ memberId: req.params.id, key: { $in: keys } }, 'key');
  if (existing.length) {
    return res.status(409).json({ error: 'নির্বাচিত মাসের কিছুতে আগে থেকেই জমা আছে — তালিকা হালনাগাদ করে আবার চেষ্টা করুন' });
  }
  const entries = await Entry.insertMany(keys.map(key => ({
    memberId: req.params.id,
    key,
    date,
    amount,
    bookNo: String(req.body.bookNo || '').trim(),
  })));
  res.json(entries);
});

// একটা নির্দিষ্ট key (মাস/এককালীন/লেভি) এর জমা যোগ বা পরিবর্তন করা
router.put('/:id/entries/:key', requireAdmin, async (req, res) => {
  const { date, amount, bookNo } = req.body;
  if (!amount || Number(amount) <= 0) return res.status(400).json({ error: 'সঠিক পরিমাণ দিন' });
  const e = await Entry.findOneAndUpdate(
    { memberId: req.params.id, key: req.params.key },
    { date, amount: Number(amount), bookNo, memberId: req.params.id, key: req.params.key },
    { upsert: true, new: true }
  );
  res.json(e);
});

router.delete('/:id/entries/:key', requireAdmin, async (req, res) => {
  await Entry.findOneAndDelete({ memberId: req.params.id, key: req.params.key });
  res.json({ ok: true });
});

module.exports = router;
