const router = require('express').Router();
const Project = require('../models/Project');
const Income = require('../models/Income');
const Expense = require('../models/Expense');
const requireAdmin = require('../middleware/auth');

router.get('/', async (req, res) => {
  res.json(await Project.find().sort({ createdAt: -1 }));
});

router.post('/', requireAdmin, async (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'প্রজেক্টের নাম দিন' });
  const project = await Project.create({
    name,
    description: (req.body.description || '').trim(),
    startDate: req.body.startDate || '',
    endDate: req.body.endDate || '',
    status: req.body.status === 'completed' ? 'completed' : 'ongoing',
  });
  res.json(project);
});

router.put('/:id', requireAdmin, async (req, res) => {
  const update = {};
  ['name', 'description', 'startDate', 'endDate', 'status'].forEach(field => {
    if (req.body[field] !== undefined) update[field] = req.body[field];
  });
  if (update.name !== undefined) update.name = String(update.name).trim();
  if (!update.name) return res.status(400).json({ error: 'প্রজেক্টের নাম দিন' });
  if (update.status !== undefined) update.status = update.status === 'completed' ? 'completed' : 'ongoing';
  const project = await Project.findByIdAndUpdate(req.params.id, update, { new: true });
  if (!project) return res.status(404).json({ error: 'প্রজেক্ট খুঁজে পাওয়া যায়নি' });
  await Promise.all([
    Income.updateMany({ projectId: project._id }, { projectName: project.name }),
    Expense.updateMany({ projectId: project._id }, { projectName: project.name }),
  ]);
  res.json(project);
});

router.delete('/:id', requireAdmin, async (req, res) => {
  const project = await Project.findByIdAndDelete(req.params.id);
  if (!project) return res.status(404).json({ error: 'প্রজেক্ট খুঁজে পাওয়া যায়নি' });
  await Promise.all([
    Income.deleteMany({ projectId: req.params.id }),
    Expense.deleteMany({ projectId: req.params.id }),
  ]);
  res.json({ ok: true });
});

module.exports = router;
