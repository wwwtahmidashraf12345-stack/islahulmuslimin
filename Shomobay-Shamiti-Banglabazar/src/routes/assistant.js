const router = require('express').Router();
const Org = require('../models/Org');
const Member = require('../models/Member');
const Entry = require('../models/Entry');
const Income = require('../models/Income');
const Expense = require('../models/Expense');
const Levy = require('../models/Levy');
const Project = require('../models/Project');

const taka = (value) => new Intl.NumberFormat('bn-BD', {
  maximumFractionDigits: 0,
}).format(Number(value || 0)) + ' টাকা';

async function getContext() {
  const [org, members, entries, incomes, expenses, levies, projects] = await Promise.all([
    Org.findOne(),
    Member.find({}, 'name memberType shares'),
    Entry.find({}, 'amount'),
    Income.find({}, 'amount desc date'),
    Expense.find({}, 'amount desc date'),
    Levy.find({}, 'title amount date'),
    Project.find({}, 'name description status'),
  ]);

  const savings = entries.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const income = incomes.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const expense = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const balance = savings + income - expense;
  const regularMembers = members.filter((member) => member.memberType !== 'teacher').length;
  const teacherMembers = members.filter((member) => member.memberType === 'teacher').length;
  const totalShares = members.reduce((sum, member) => sum + Number(member.shares || 0), 0);
  const ongoingProjects = projects.filter((project) => project.status !== 'completed');

  return {
    org: org ? {
      name: org.name,
      tagline: org.tagline,
      established: org.established,
      address: org.address,
      contact: org.contact,
      contactPhone: org.contactPhone,
      accountStartYear: org.accountStartYear,
      accountEndYear: org.accountEndYear,
      notices: (org.notices || []).slice(0, 10),
    } : null,
    memberCount: members.length,
    regularMembers,
    teacherMembers,
    totalShares,
    savings,
    income,
    expense,
    balance,
    levies: levies.map((levy) => ({ title: levy.title, amount: Number(levy.amount || 0), date: levy.date })),
    projects: projects.map((project) => ({
      name: project.name,
      description: project.description,
      status: project.status,
    })),
    ongoingProjectCount: ongoingProjects.length,
  };
}

function answerFromContext(message, context) {
  const text = message.toLowerCase().replace(/[?!,।]/g, ' ');
  const orgName = context.org?.name || 'এই সংগঠন';
  const wantsBalance = text.includes('ব্যালেন্স') || text.includes('ব্যালান্স') || text.includes('বর্তমান টাকা') || text.includes('balance');
  const wantsMembers = text.includes('সদস্য') || text.includes('কতজন') || text.includes('member');
  const wantsIncome = text.includes('আয়') || text.includes('আয়') || text.includes('income');
  const wantsExpense = text.includes('ব্যয়') || text.includes('ব্যয়') || text.includes('expense');
  const wantsProject = text.includes('প্রজেক্ট') || text.includes('প্রকল্প') || text.includes('project');
  const wantsLevy = text.includes('লেভি') || text.includes('levy');
  const wantsOrg = text.includes('নাম') || text.includes('ঠিকানা') || text.includes('প্রতিষ্ঠা') || text.includes('যোগাযোগ') || text.includes('address') || text.includes('organization') || text.includes('সংগঠন');

  if (wantsBalance) {
    return `${orgName}-এর বর্তমান হিসাব অনুযায়ী ব্যালেন্স ${taka(context.balance)}। এতে সঞ্চয় ${taka(context.savings)}, মোট আয় ${taka(context.income)} এবং মোট ব্যয় ${taka(context.expense)} হিসাব করা হয়েছে।`;
  }
  if (wantsMembers) {
    return `${orgName}-এ বর্তমানে ${context.memberCount} জন সদস্য আছে—সাধারণ সদস্য ${context.regularMembers} জন, শিক্ষক সদস্য ${context.teacherMembers} জন। মোট শেয়ার ${context.totalShares}টি।`;
  }
  if (wantsIncome) {
    return `${orgName}-এর মোট আয় ${taka(context.income)} এবং সঞ্চয় হিসেবে জমা আছে ${taka(context.savings)}।`;
  }
  if (wantsExpense) {
    return `${orgName}-এর মোট ব্যয় ${taka(context.expense)}।`;
  }
  if (wantsProject) {
    if (!context.projects.length) return 'বর্তমানে সিস্টেমে কোনো প্রজেক্টের তথ্য নেই।';
    const names = context.projects.map((project) =>
      `${project.name} (${project.status === 'completed' ? 'সম্পন্ন' : 'চলমান'})`
    ).join(', ');
    return `প্রজেক্টের তালিকা: ${names}। বর্তমানে চলমান প্রজেক্ট ${context.ongoingProjectCount}টি।`;
  }
  if (wantsLevy) {
    if (!context.levies.length) return 'বর্তমানে কোনো বিশেষ লেভির তথ্য নেই।';
    return 'বিশেষ লেভির তথ্য: ' + context.levies
      .map((levy) => `${levy.title}—প্রতি শেয়ারে ${taka(levy.amount)}${levy.date ? ` (${levy.date})` : ''}`)
      .join('; ') + '।';
  }
  if (wantsOrg) {
    const parts = [`${orgName}`];
    if (context.org?.established) parts.push(`প্রতিষ্ঠিত ${context.org.established} সালে`);
    if (context.org?.address) parts.push(`ঠিকানা: ${context.org.address}`);
    if (context.org?.contact) parts.push(`দায়িত্বশীল: ${context.org.contact}`);
    if (context.org?.contactPhone) parts.push(`যোগাযোগ: ${context.org.contactPhone}`);
    return parts.join('। ') + '।';
  }
  return `${orgName}-এর হিসাব থেকে জানতে পারেন সদস্যসংখ্যা, ব্যালেন্স, আয়, ব্যয়, লেভি বা প্রজেক্ট সম্পর্কে। যেমন—“বর্তমান ব্যালেন্স কত?”, “কয়জন সদস্য আছে?” বা “প্রজেক্টের তালিকা দিন।”`;
}

async function openAiAnswer(message, history, context) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content: `আপনি সংগঠন ব্যবস্থাপনা সিস্টেমের বাংলা সহকারী। শুধু নিচের ডেটা ও সিস্টেমের পরিচিত গঠনের ভিত্তিতে উত্তর দিন। অনুমান করবেন না; জানা না থাকলে স্পষ্ট বলুন। ব্যক্তিগত সদস্য তথ্য প্রকাশ করবেন না। ডেটা: ${JSON.stringify(context)}`
        },
        ...history.slice(-8),
        { role: 'user', content: message },
      ],
    }),
  });
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenAI request failed: ${response.status} ${error.slice(0, 300)}`);
  }
  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || null;
}

router.post('/chat', async (req, res) => {
  try {
    const message = String(req.body.message || '').trim();
    if (!message) return res.status(400).json({ error: 'বার্তা লিখুন' });
    if (message.length > 1000) return res.status(400).json({ error: 'বার্তা ১০০০ অক্ষরের মধ্যে দিন' });

    const history = Array.isArray(req.body.history) ? req.body.history
      .filter((item) => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string')
      .slice(-8)
      .map((item) => ({ role: item.role, content: item.content.slice(0, 1000) })) : [];

    const context = await getContext();
    let answer;
    try {
      answer = await openAiAnswer(message, history, context);
    } catch (error) {
      console.error(error.message);
      answer = null;
    }
    if (!answer) answer = answerFromContext(message, context);

    res.json({ answer, aiEnabled: Boolean(process.env.OPENAI_API_KEY) });
  } catch (error) {
    console.error('Assistant error:', error);
    res.status(500).json({ error: 'সহকারী উত্তর দিতে পারছে না' });
  }
});

module.exports = router;
