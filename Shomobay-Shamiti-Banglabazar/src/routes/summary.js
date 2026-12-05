const router = require('express').Router();
const Entry = require('../models/Entry');
const Income = require('../models/Income');
const Expense = require('../models/Expense');
const Member = require('../models/Member');
const Levy = require('../models/Levy');
const Org = require('../models/Org');

router.get('/', async (req, res) => {
  const [entries, income, expense, members, levies, org] = await Promise.all([
    Entry.find({}, 'memberId amount'),
    Income.find({}, 'amount'),
    Expense.find({}, 'amount'),
    Member.find({}, 'name memberType shares'),
    Levy.find({}, 'amount'),
    Org.findOne(),
  ]);
  const savingsTotal = entries.reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalIncome = income.reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalExpense = expense.reduce((s, e) => s + Number(e.amount || 0), 0);
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth() + 1;
  const endYear = org && Number(org.accountEndYear) >= 2025
    ? Math.min(Number(org.accountEndYear), 2100)
    : Math.max(2025, year);
  if (year > endYear) { year = endYear; month = 12; }
  const regularMonths = year < 2025 ? 0 : (year - 2025) * 12 + month;
  const regularExpected = members.reduce((sum, member) => {
    return sum + (member.memberType === 'teacher' ? 100 : 50) * regularMonths;
  }, 0);
  const levyRatePerShare = levies.reduce((sum, levy) => sum + Number(levy.amount || 0), 0);
  const expectedPerShare = levyRatePerShare;
  const totalShares = members.reduce((sum, member) => sum + Number(member.shares || 0), 0);
  const oneTimeAndLevyExpected = totalShares * expectedPerShare;
  const totalExpected = regularExpected + oneTimeAndLevyExpected;
  const actualByMember = new Map();
  entries.forEach(entry => {
    const memberId = String(entry.memberId);
    actualByMember.set(memberId, (actualByMember.get(memberId) || 0) + Number(entry.amount || 0));
  });
  const dueByMember = members.map(member => {
    const monthlyExpected = (member.memberType === 'teacher' ? 100 : 50) * regularMonths;
    const memberExpected = monthlyExpected + Number(member.shares || 0) * expectedPerShare;
    return Math.max(0, memberExpected - (actualByMember.get(String(member._id)) || 0));
  });
  const totalDue = dueByMember.reduce((sum, due) => sum + due, 0);
  const dueCount = dueByMember.filter(due => due > 0).length;
  res.json({
    memberCount: members.length,
    totalShares,
    savingsTotal,
    totalIncome,
    totalExpense,
    totalExpected,
    totalDue,
    paidCount: members.length - dueCount,
    dueCount,
    balance: savingsTotal + totalIncome - totalExpense,
  });
});

module.exports = router;
