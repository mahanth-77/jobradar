import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
console.log('Total jobs:', jobs.length);

const sample = jobs[0];
console.log('Sample job keys:', Object.keys(sample));

// Measure size contribution per field across the catalog
const fieldSizes: Record<string, number> = {};
for (const j of jobs) {
  for (const [k, v] of Object.entries(j)) {
    const s = JSON.stringify(v)?.length || 0;
    fieldSizes[k] = (fieldSizes[k] || 0) + s;
  }
}

console.log('\nField size contributions (in KB):');
Object.entries(fieldSizes)
  .sort((a, b) => b[1] - a[1])
  .forEach(([k, size]) => {
    console.log(` - ${k}: ${(size / 1024).toFixed(1)} KB`);
  });
