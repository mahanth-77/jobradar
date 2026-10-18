import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const activeJobs = jobs.filter((j: any) => j.verificationStatus === 'Verified');

const physicalIndia = activeJobs.filter((j: any) => {
  const loc = j.location.toLowerCase();
  return (
    loc.includes('india') ||
    loc.includes('bangalore') ||
    loc.includes('bengaluru') ||
    loc.includes('hyderabad') ||
    loc.includes('pune') ||
    loc.includes('mumbai') ||
    loc.includes('delhi') ||
    loc.includes('gurgaon') ||
    loc.includes('noida')
  );
});

const openWorldwide = activeJobs.filter((j: any) => {
  return j.remoteEligibility === 'open_worldwide';
});

console.log('Physically based in India (On-site, Hybrid, or India-based Remote):', physicalIndia.length);
console.log('Open Worldwide Remote (eligible from India):', openWorldwide.length);

// Check if any overlap
const both = activeJobs.filter((j: any) => {
  const loc = j.location.toLowerCase();
  const isPhys = loc.includes('india') || loc.includes('bangalore') || loc.includes('bengaluru') || loc.includes('hyderabad') || loc.includes('pune') || loc.includes('mumbai');
  return isPhys && j.remoteEligibility === 'open_worldwide';
});
console.log('Both physical India and worldwide remote:', both.length);

// Let's sample physical India jobs
console.log('\nSample physical India jobs:');
physicalIndia.slice(0, 8).forEach((j: any) => {
  console.log(` - [${j.employer}] ${j.title} | ${j.location} | ${j.experienceLevel} | ${j.category}`);
});

// Let's sample worldwide remote jobs
console.log('\nSample Worldwide Remote jobs:');
openWorldwide.slice(0, 8).forEach((j: any) => {
  console.log(` - [${j.employer}] ${j.title} | ${j.location} | ${j.experienceLevel} | ${j.category}`);
});
