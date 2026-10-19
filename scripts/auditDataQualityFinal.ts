import fs from 'fs';
import type { JobListing } from '../src/types/job';

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

console.log('=== DATA QUALITY AUDIT (public/data/latest-jobs.json) ===');
console.log(`Total records: ${jobs.length}`);

// 1. Separate categories
const activeJobs = jobs.filter(j => j.verificationStatus === 'Verified');
const closedJobs = jobs.filter(j => j.verificationStatus === 'Closed');
const unverifiedJobs = jobs.filter(j => j.verificationStatus === 'Unverified');

console.log(`- Verified Active Jobs: ${activeJobs.length}`);
console.log(`- Closed / Inactive Jobs: ${closedJobs.length}`);
console.log(`- Unverified Jobs: ${unverifiedJobs.length}`);

// Breakdown among active jobs
const confirmedFreshers = activeJobs.filter(
  j => j.fresherCategory === 'confirmed_fresher' ||
       j.experienceLevel === 'fresher_0_yoe' ||
       j.experienceLevel === '2026_graduate' && j.employmentType !== 'internship'
);

const eligibleInternships = activeJobs.filter(
  j => j.fresherCategory === 'eligible_internship' ||
       j.employmentType === 'internship'
);

const unspecifiedExp = activeJobs.filter(
  j => j.isExperienceUnspecified === true ||
       j.experienceLevel === 'experience_not_specified'
);

const manualReview = activeJobs.filter(
  j => !confirmedFreshers.includes(j) &&
       !eligibleInternships.includes(j) &&
       !unspecifiedExp.includes(j)
);

console.log(`\nActive Jobs Classification Breakdown:`);
console.log(`1. Confirmed Fresher / 2026 Grad Full-Time: ${confirmedFreshers.length}`);
console.log(`2. Eligible Internships (Student Enrollment): ${eligibleInternships.length}`);
console.log(`3. Experience Unspecified (Review Required): ${unspecifiedExp.length}`);
console.log(`4. Experienced Junior / Manual Review (1-3 YOE): ${manualReview.length}`);

// 2. Check for false-positive freshers (any confirmed fresher that asks for >0 YOE or is closed)
const falsePositiveFreshers = confirmedFreshers.filter(j => {
  const reqYrs = j.eligibility?.maxExperienceYearsRequired ?? 0;
  const desc = (j.title + ' ' + (j.description || '')).toLowerCase();
  const asksFor2Plus = /(?:2\+|3\+|4\+|5\+|\b[2-9]\s*years?\b)/i.test(j.title);
  return j.verificationStatus !== 'Verified' || reqYrs > 1 || asksFor2Plus;
});
console.log(`\nFalse-Positive Confirmed Freshers: ${falsePositiveFreshers.length}`);
if (falsePositiveFreshers.length > 0) {
  falsePositiveFreshers.slice(0, 5).forEach(f => console.log(' - FP:', f.id, f.title, f.employer));
}

// 3. Check for future timestamps or stale timestamps
const nowMs = Date.now();
const futureTimestampJobs = jobs.filter(j => {
  const t = j.lastCheckedAt ? new Date(j.lastCheckedAt).getTime() : 0;
  return t > nowMs + 60000; // >1 minute in future
});
console.log(`Future Timestamps (>1m in future): ${futureTimestampJobs.length}`);

// 4. Duplicate requisitions check
const sourceKeyMap = new Map<string, string[]>();
for (const j of jobs) {
  const key = `${j.sourceId}::${j.sourceJobId || j.originalSourceUrl}`;
  if (!sourceKeyMap.has(key)) sourceKeyMap.set(key, []);
  sourceKeyMap.get(key)!.push(j.id);
}
const duplicateReqs = Array.from(sourceKeyMap.entries()).filter(([_, ids]) => ids.length > 1);
console.log(`Duplicate Requisitions: ${duplicateReqs.length}`);

// 5. Direct links integrity
const brokenDirectLinks = jobs.filter(j => {
  const url = j.employerApplyUrl || j.originalSourceUrl;
  return !url || !url.startsWith('http');
});
console.log(`Malformed / Broken Links: ${brokenDirectLinks.length}`);
