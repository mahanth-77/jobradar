import fs from 'fs';
import type { JobListing } from '../src/types/job';

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

console.log('=== AUDIT OF LIVE JOB CATALOGUE ===');
console.log('Total records in public/data/latest-jobs.json:', jobs.length);

// 1. Stable Source IDs and Canonical Application URLs
const uniqueIds = new Set(jobs.map(j => j.id));
console.log('Unique source job IDs:', uniqueIds.size);

const urlMap = new Map<string, number>();
for (const j of jobs) {
  const url = j.employerApplyUrl || j.originalSourceUrl || '';
  const normUrl = url.toLowerCase().split('?')[0].replace(/\/+$/, '');
  urlMap.set(normUrl, (urlMap.get(normUrl) || 0) + 1);
}
console.log('Unique canonical application URLs:', urlMap.size);

// 2. Check for sample/demo records
const demoJobs = jobs.filter(j => 
  j.id.includes('demo') || 
  j.id.includes('mock') || 
  j.isSampleData === true ||
  j.employer.toLowerCase().includes('sample') ||
  j.employer.toLowerCase().includes('demo') ||
  (j.employerApplyUrl && j.employerApplyUrl.includes('example.com'))
);
console.log('Sample/Demo records found:', demoJobs.length);

// 3. Status breakdown
const statusCounts: Record<string, number> = {};
for (const j of jobs) {
  statusCounts[j.verificationStatus] = (statusCounts[j.verificationStatus] || 0) + 1;
}
console.log('\nStatus Breakdown:');
for (const [status, count] of Object.entries(statusCounts)) {
  console.log(`- ${status}: ${count}`);
}

const openJobs = jobs.filter(j => j.verificationStatus === 'Verified' || j.verificationStatus === 'Needs recheck');
const closedJobs = jobs.filter(j => j.verificationStatus === 'Closed');
console.log(`Total Open Technical Roles: ${openJobs.length}`);
console.log(`Total Closed Historical Roles: ${closedJobs.length}`);
console.log(`Sum (Open + Closed): ${openJobs.length + closedJobs.length} === Total: ${jobs.length}`);

// 4. Detailed Eligibility Revalidation on Open Jobs
const seniorKeywords = ['senior', 'staff', 'principal', 'lead', 'director', 'vp', 'head of', 'manager', 'architect'];

const seniorFalsePositives: JobListing[] = [];
const strictFresherRoles: JobListing[] = [];
const internshipRoles: JobListing[] = [];
const unspecifiedRoles: JobListing[] = [];
const experienced3PlusRoles: JobListing[] = [];

for (const j of openJobs) {
  const titleLower = j.title.toLowerCase();
  
  // Check if classified as fresher/0-2 YOE
  const isClaimedFresher = 
    j.experienceLevel === '2026_graduate' ||
    j.experienceLevel === 'fresher_0_yoe' ||
    j.experienceLevel === '0_to_1_yoe' ||
    j.experienceLevel === '1_to_2_yoe' ||
    j.eligibility.accepts2026Grads ||
    j.eligibility.acceptsFreshers;

  // Check internships
  const isIntern = 
    j.employmentType === 'internship' || 
    j.category === 'internship_graduate_program' || 
    titleLower.includes('intern');
  
  if (isIntern) {
    internshipRoles.push(j);
  }

  // Check unspecified experience
  if (j.isExperienceUnspecified || j.experienceLevel === 'experience_not_specified') {
    unspecifiedRoles.push(j);
  }

  if (isClaimedFresher && !j.isExperienceUnspecified) {
    const hasSeniorTitle = seniorKeywords.some(k => titleLower.includes(k) && !titleLower.includes('assistant'));
    const requiresSeniorYears = 
      j.eligibility.minExperienceYearsRequired && j.eligibility.minExperienceYearsRequired > 2;
    const maxYearsViolation = 
      j.eligibility.maxExperienceYearsRequired && j.eligibility.maxExperienceYearsRequired > 2;

    if (hasSeniorTitle || requiresSeniorYears || maxYearsViolation) {
      seniorFalsePositives.push(j);
    } else {
      strictFresherRoles.push(j);
    }
  } else if (!isClaimedFresher && !j.isExperienceUnspecified && !isIntern) {
    experienced3PlusRoles.push(j);
  }
}

console.log('\n=== ELIGIBILITY AUDIT RESULTS ===');
console.log('Senior false positives detected in fresher tier:', seniorFalsePositives.length);
if (seniorFalsePositives.length > 0) {
  console.log('Examples of false positives:');
  seniorFalsePositives.slice(0, 5).forEach(j => {
    console.log(`  - [${j.employer}] "${j.title}": minExp=${j.eligibility.minExperienceYearsRequired}, maxExp=${j.eligibility.maxExperienceYearsRequired}`);
  });
}

console.log('Strict Fresher / 2026 Grad / 0-2 YOE count:', strictFresherRoles.length);
console.log('Internships count:', internshipRoles.length);
console.log('Experience Unspecified count:', unspecifiedRoles.length);

// Calculate overlap between strict fresher and internships
const overlap = strictFresherRoles.filter(f => 
  internshipRoles.some(i => i.id === f.id)
);
console.log('Overlap (Strict Fresher AND Internship):', overlap.length);

// Distinct candidate opportunities (Fresher OR Internship)
const distinctCandidateOpportunities = new Set([
  ...strictFresherRoles.map(j => j.id),
  ...internshipRoles.map(j => j.id)
]);
console.log('Distinct Candidate Opportunities (Fresher UNION Internship):', distinctCandidateOpportunities.size);

// 5. Geographic Audit on Open Jobs
const indiaOnSiteHybrid = openJobs.filter(j => 
  (j.location.toLowerCase().includes('india') || 
   j.allowedCountries.includes('India')) && 
  (j.workArrangement === 'on_site' || j.workArrangement === 'hybrid')
);

const indiaRemote = openJobs.filter(j => 
  j.workArrangement === 'remote' && 
  (j.remoteEligibility === 'india_only' || 
   (j.allowedCountries.includes('India') && j.allowedCountries.length === 1) ||
   j.location.toLowerCase().includes('india remote') ||
   j.location.toLowerCase().includes('remote, india') ||
   j.location.toLowerCase().includes('remote - india'))
);

const worldwideRemoteOpenToIndia = openJobs.filter(j => 
  j.workArrangement === 'remote' && 
  (j.remoteEligibility === 'open_worldwide' || 
   (j.allowedCountries.includes('India') && j.allowedCountries.length > 1 && !j.allowedCountries.includes('United States Only')))
);

console.log('\n=== GEOGRAPHIC AUDIT RESULTS ===');
console.log('India On-Site / Hybrid:', indiaOnSiteHybrid.length);
console.log('India Remote:', indiaRemote.length);
console.log('Worldwide Remote Open to India:', worldwideRemoteOpenToIndia.length);
console.log('Total India-Eligible Open Roles:', indiaOnSiteHybrid.length + indiaRemote.length + worldwideRemoteOpenToIndia.length);

// 6. Java / Backend Roles Audit
const javaCandidatesStrict = Array.from(distinctCandidateOpportunities)
  .map(id => jobs.find(j => j.id === id)!)
  .filter(j => {
    const isIndia = 
      j.location.toLowerCase().includes('india') || 
      j.allowedCountries.includes('India') || 
      j.remoteEligibility === 'open_worldwide';
    const isJava = 
      j.title.toLowerCase().includes('java') || 
      j.title.toLowerCase().includes('backend') ||
      j.skills.some(s => s.toLowerCase() === 'java' || s.toLowerCase() === 'spring boot');
    return isIndia && isJava;
  });

console.log('\n=== JAVA / BACKEND AUDIT ===');
console.log('Java/Backend Candidate Opportunities (Strict Fresher/Intern + India Eligible):', javaCandidatesStrict.length);
javaCandidatesStrict.forEach(j => {
  console.log(`  - [${j.employer}] "${j.title}" (${j.location}): ${j.employerApplyUrl}`);
});
