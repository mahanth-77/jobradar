import fs from 'fs';
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';
import type { JobListing } from '../src/types/job';

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const openJobs = jobs.filter(j => j.verificationStatus === 'Verified');

console.log('=== BOTTLENECK AUDIT: CURRENT BASELINE ===');
console.log('Total Jobs in Feed:', jobs.length);
console.log('Active Open Jobs:', openJobs.length);
console.log('Closed Jobs:', jobs.length - openJobs.length);

// 1. Connector stats
const jobsBySource = new Map<string, { total: number; open: number }>();
for (const job of jobs) {
  const existing = jobsBySource.get(job.sourceId) || { total: 0, open: 0 };
  existing.total++;
  if (job.verificationStatus === 'Verified') existing.open++;
  jobsBySource.set(job.sourceId, existing);
}

console.log('\nTotal Registered Connectors in EMPLOYER_SOURCE_REGISTRY:', EMPLOYER_SOURCE_REGISTRY.length);
console.log('Connectors with jobs in catalog:', jobsBySource.size);

// 2. Experience level distribution among open jobs
const expDist: Record<string, number> = {};
for (const job of openJobs) {
  const lvl = job.experienceLevel;
  expDist[lvl] = (expDist[lvl] || 0) + 1;
}
console.log('\nExperience Level Distribution among Active Open Jobs (3,572):');
console.table(expDist);

// 3. Search for potential fresher/junior titles classified as "experience_not_specified" or "experienced_3_plus_yoe"
const juniorTitleRegex = /\b(?:software\s*engineer\s*(?:i|1)\b|sde\s*(?:i|1)\b|junior|entry[\s-]level|associate|graduate|trainee|early\s*career|campus|intern|apprentice)\b/i;

const juniorInUnspecified: JobListing[] = [];
const juniorInExperienced: JobListing[] = [];

for (const job of openJobs) {
  if (juniorTitleRegex.test(job.title)) {
    if (job.experienceLevel === 'experience_not_specified') {
      juniorInUnspecified.push(job);
    } else if (job.experienceLevel === 'experienced_3_plus_yoe') {
      juniorInExperienced.push(job);
    }
  }
}

console.log('\nPotential Entry-Level Titles classified as experience_not_specified:', juniorInUnspecified.length);
if (juniorInUnspecified.length > 0) {
  console.log('Sample in experience_not_specified:');
  juniorInUnspecified.slice(0, 15).forEach(j => {
    console.log(`- [${j.employer}] "${j.title}" (Loc: ${j.location}) -> Stated: ${j.experienceLabel}`);
  });
}

console.log('\nPotential Entry-Level Titles classified as experienced_3_plus_yoe:', juniorInExperienced.length);
if (juniorInExperienced.length > 0) {
  console.log('Sample in experienced_3_plus_yoe:');
  juniorInExperienced.slice(0, 10).forEach(j => {
    console.log(`- [${j.employer}] "${j.title}" -> ${j.eligibility.summary}`);
  });
}

// 4. Geographic breakdown of freshers & internships
const fresherJobs = openJobs.filter(j => 
  j.experienceLevel === '2026_graduate' ||
  j.experienceLevel === 'fresher_0_yoe' ||
  j.experienceLevel === '0_to_1_yoe' ||
  j.experienceLevel === '1_to_2_yoe' ||
  j.eligibility.accepts2026Grads ||
  j.eligibility.acceptsFreshers
);

console.log('\nTotal Fresher/Internship Eligible Open Jobs:', fresherJobs.length);

const fresherIndia = fresherJobs.filter(j =>
  (j.allowedCountries && j.allowedCountries.includes('India')) ||
  j.remoteEligibility === 'open_worldwide' ||
  j.remoteEligibility === 'india_only' ||
  (j.location && j.location.toLowerCase().includes('india'))
);

console.log('- Open to India (Onsite, Hybrid, Remote, Worldwide):', fresherIndia.length);
console.log('  - India Onsite/Hybrid:', fresherIndia.filter(j => j.location.toLowerCase().includes('india') && j.workArrangement !== 'remote').length);
console.log('  - India Remote:', fresherIndia.filter(j => j.remoteEligibility === 'india_only').length);
console.log('  - Worldwide Remote open to India:', fresherIndia.filter(j => j.remoteEligibility === 'open_worldwide').length);
console.log('- Restricted outside India (US, UK, EMEA, etc.):', fresherJobs.length - fresherIndia.length);

// 5. Check what connectors are currently returning SWE jobs and who is returning 0
console.log('\nConnectors returning 0 active jobs:');
for (const reg of EMPLOYER_SOURCE_REGISTRY) {
  const stat = jobsBySource.get(reg.id);
  if (!stat || stat.open === 0) {
    console.log(`- [${reg.platform}] ${reg.companyName} (${reg.boardToken}) -> Open: ${stat?.open || 0}, Total in DB: ${stat?.total || 0}`);
  }
}
