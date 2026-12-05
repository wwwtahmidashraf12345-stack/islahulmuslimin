require('dotenv').config();

const connectDB = require('../src/config/db');
const Org = require('../src/models/Org');

async function setupOrg() {
  await connectDB();

  let org = await Org.findOne();
  if (!org) {
    org = await Org.create({
      name: 'বাংলাবাজার ইসলাহুল মুসলিমীন ইসলামী সংগঠন',
      established: '1984',
    });
  } else {
    let changed = false;

    if (!org.name) {
      org.name = 'বাংলাবাজার ইসলাহুল মুসলিমীন ইসলামী সংগঠন';
      changed = true;
    }
    if (!org.established) {
      org.established = '1984';
      changed = true;
    }
    if (changed) await org.save();
  }

  console.log('সংস্থার মূল তথ্য প্রস্তুত হয়েছে:', org.name);
  process.exit(0);
}

setupOrg().catch((error) => {
  console.error('সংস্থা প্রস্তুত করতে ব্যর্থ:', error.message);
  process.exit(1);
});
