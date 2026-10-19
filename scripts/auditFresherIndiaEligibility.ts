import fs from 'fs';
import type { JobListing } from '../src/types/job';

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const activeJobs = jobs.filter(j => j.verificationStatus === 'Verified');

function getPrimaryCategory(j: JobListing): string {
  if (j.employmentType === 'internship' || j.fresherCategory === 'eligible_internship') return 'eligible_internship';
  if (
    j.fresherCategory === 'confirmed_fresher' ||
    j.experienceLevel === 'fresher_0_yoe' ||
    (j.experienceLevel === '2026_graduate' && j.employmentType !== 'internship')
  ) {
    return 'confirmed_fresher';
  }
  if (j.isExperienceUnspecified === true || j.experienceLevel === 'experience_not_specified') return 'experience_unspecified';
  return 'experienced_junior_review';
}

const freshers = activeJobs.filter(j => getPrimaryCategory(j) === 'confirmed_fresher');

console.log(`Total Global Confirmed Freshers: ${freshers.length}\n`);

const indiaFreshers: JobListing[] = [];
const nonIndiaFreshers: JobListing[] = [];

for (const j of freshers) {
  const locLower = (j.location || '').toLowerCase();
  const isIndiaLoc =
    locLower.includes('india') ||
    locLower.includes('bengaluru') ||
    locLower.includes('bangalore') ||
    locLower.includes('hyderabad') ||
    locLower.includes('pune') ||
    locLower.includes('delhi') ||
    locLower.includes('mumbai') ||
    locLower.includes('chennai') ||
    locLower.includes('noida') ||
    locLower.includes('gurgaon') ||
    locLower.includes('gurugram');

  const isWorldwide = j.remoteEligibility === 'open_worldwide';
  const isIndiaRemote = j.remoteEligibility === 'india_only';
  const allowedHasIndia = (j.allowedCountries || []).some(
    c => c.toLowerCase() === 'india' || c.toLowerCase() === 'worldwide'
  );

  const isIndiaEligible = isIndiaLoc || isWorldwide || isIndiaRemote || allowedHasIndia;

  if (isIndiaEligible) {
    indiaFreshers.push(j);
  } else {
    nonIndiaFreshers.push(j);
  }
}

console.log(`=== INDIA-ELIGIBLE CONFIRMED FRESHERS: ${indiaFreshers.length} ===`);
for (const j of indiaFreshers) {
  console.log(`- [${j.id}] ${j.employer} — ${j.title}`);
  console.log(`  Location: ${j.location} | Remote: ${j.remoteEligibility}`);
  console.log(`  URL: ${j.employerApplyUrl || j.originalSourceUrl}`);
}

console.log(`\n=== NON-INDIA (US/UK/EU LOCAL ONLY) CONFIRMED FRESHERS: ${nonIndiaFreshers.length} ===`);
for (const j of nonIndiaFreshers) {
  console.log(`- [${j.id}] ${j.employer} — ${j.title} (${j.location})`);
}
