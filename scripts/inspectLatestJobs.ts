import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
console.log('Total jobs in latest-jobs.json:', jobs.length);
const active = jobs.filter((j: any) => j.verificationStatus === 'Verified');
const closed = jobs.filter((j: any) => j.verificationStatus === 'Closed');
console.log('Active:', active.length, 'Closed:', closed.length);

const categories: Record<string, number> = {};
const expLevels: Record<string, number> = {};
const fresherCats: Record<string, number> = {};

for (const j of active) {
  categories[j.category] = (categories[j.category] || 0) + 1;
  expLevels[j.experienceLevel] = (expLevels[j.experienceLevel] || 0) + 1;
  fresherCats[j.fresherCategory] = (fresherCats[j.fresherCategory] || 0) + 1;
}
console.log('Categories:', categories);
console.log('Experience Levels:', expLevels);
console.log('Fresher Categories:', fresherCats);
