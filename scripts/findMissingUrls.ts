import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

const missingUrl = jobs.filter((j: any) => !j.applicationUrl);
console.log('Jobs with missing or undefined applicationUrl:', missingUrl.length);
if (missingUrl.length > 0) {
  console.log('Sample record keys:', Object.keys(missingUrl[0]));
  console.log('Sample record:', JSON.stringify(missingUrl[0], null, 2));
}
