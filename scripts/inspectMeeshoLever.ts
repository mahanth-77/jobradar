import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const meeshoJobs = jobs.filter((j: any) => j.employer === 'Meesho');
console.log('Meesho jobs count:', meeshoJobs.length);
meeshoJobs.slice(0, 3).forEach((j: any) => {
  console.log(`Meesho job: "${j.title}" | location: "${j.location}" | allowedCountries:`, j.allowedCountries, '| remoteEligibility:', j.remoteEligibility);
});
