import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const digest = JSON.parse(fs.readFileSync('public/data/latest-digest.json', 'utf8'));

const openJobs = jobs.filter((j: any) => j.verificationStatus === 'Verified');
const closedJobs = jobs.filter((j: any) => j.verificationStatus === 'Closed');

console.log('=== CATALOG ACCOUNTING SUMMARY ===');
console.log('Total Stored Jobs in Repository:', jobs.length);
console.log('Active Open Technical Jobs (Verified):', openJobs.length);
console.log('Historical Closed / Filtered Jobs (Closed):', closedJobs.length);

// India & Worldwide Remote
const physicalIndia = openJobs.filter((j: any) => {
  const loc = (j.location || '').toLowerCase();
  const c = j.allowedCountries || [];
  return (
    c.includes('India') ||
    loc.includes('india') ||
    loc.includes('bangalore') ||
    loc.includes('bengaluru') ||
    loc.includes('hyderabad') ||
    loc.includes('pune') ||
    loc.includes('mumbai') ||
    loc.includes('delhi') ||
    loc.includes('gurgaon') ||
    loc.includes('noida') ||
    loc.includes('chennai') ||
    loc.includes('karnataka')
  ) && j.remoteEligibility !== 'open_worldwide';
});

const openWorldwide = openJobs.filter((j: any) => j.remoteEligibility === 'open_worldwide');
const totalIndiaPermitted = openJobs.filter((j: any) => {
  const loc = (j.location || '').toLowerCase();
  const c = j.allowedCountries || [];
  return (
    c.includes('India') ||
    loc.includes('india') ||
    loc.includes('bangalore') ||
    loc.includes('bengaluru') ||
    loc.includes('hyderabad') ||
    loc.includes('pune') ||
    loc.includes('mumbai') ||
    j.remoteEligibility === 'open_worldwide' ||
    j.remoteEligibility === 'india_only'
  );
});

console.log('\n=== INDIA & REMOTE ELIGIBILITY ===');
console.log('Physically based in India (On-site / Hybrid / India-only Remote):', physicalIndia.length);
console.log('Open Worldwide Remote (permitting India applicants):', openWorldwide.length);
console.log('Total Roles Open to Candidates in India:', totalIndiaPermitted.length);

// Fresher / Grad / Intern breakdown
const explicit2026 = openJobs.filter((j: any) => 
  j.experienceLevel === '2026_graduate' ||
  j.eligibility?.accepts2026Grads ||
  j.experienceLabel?.includes('2026')
);
const freshers = openJobs.filter((j: any) => 
  j.experienceLevel === 'fresher_0_yoe' ||
  j.experienceLevel === '0_to_1_yoe' ||
  j.eligibility?.acceptsFreshers
);
const internships = openJobs.filter((j: any) => 
  j.employmentType === 'internship' ||
  j.category === 'internship_graduate_program' ||
  j.experienceLabel?.includes('Internship') ||
  j.title.toLowerCase().includes('intern')
);
const unspecifiedExp = openJobs.filter((j: any) => 
  j.isExperienceUnspecified === true ||
  j.experienceLevel === 'experience_not_specified'
);
const seniorExp = openJobs.filter((j: any) => 
  j.experienceLevel === 'experienced_3_plus_yoe'
);

console.log('\n=== EXPERIENCE & BATCH BREAKDOWN (Open Catalog) ===');
console.log('2026 Batch Explicitly Eligible / New Grad:', explicit2026.length);
console.log('Fresher & 0–1 YOE Entry-Level:', freshers.length);
console.log('Software Engineering Internships:', internships.length);
console.log('Experience Not Specified (Omitted by Employer):', unspecifiedExp.length);
console.log('Senior / Mid (3+ YOE):', seniorExp.length);

// Java & Backend Breakdown
const javaBackendCategory = openJobs.filter((j: any) => j.category === 'java_backend');
const backendDeveloperCategory = openJobs.filter((j: any) => j.category === 'backend_developer');
const javaKeywordMentions = openJobs.filter((j: any) => {
  const text = `${j.title} ${j.description || ''}`.toLowerCase();
  return text.includes('java') || text.includes('spring boot') || text.includes('spring framework');
});
const javaInTitle = openJobs.filter((j: any) => {
  const t = j.title.toLowerCase();
  return t.includes('java') || t.includes('spring');
});

console.log('\n=== JAVA & BACKEND RELEVANCE ===');
console.log('Java Backend Category Roles:', javaBackendCategory.length);
console.log('Backend Developer Category Roles:', backendDeveloperCategory.length);
console.log('Java / Spring explicitly in Job Title:', javaInTitle.length);
console.log('Java / Spring Boot in Title or Description:', javaKeywordMentions.length);

// Candidate Target Intersection:
// (Java / Backend / SDE) AND (India OR Worldwide Remote) AND (Fresher / Grad / Intern / Unspecified)
const studentOpportunitiesInIndia = openJobs.filter((j: any) => {
  // Location check
  const loc = (j.location || '').toLowerCase();
  const c = j.allowedCountries || [];
  const isIndia = c.includes('India') || loc.includes('india') || loc.includes('bangalore') || loc.includes('bengaluru') ||
    loc.includes('hyderabad') || loc.includes('pune') || loc.includes('mumbai') ||
    j.remoteEligibility === 'open_worldwide' || j.remoteEligibility === 'india_only';
  if (!isIndia) return false;

  // Senior check
  if (j.experienceLevel === 'experienced_3_plus_yoe') return false;
  const t = j.title.toLowerCase();
  if (t.includes('senior') || t.includes('staff') || t.includes('principal') || t.includes('lead') || t.includes('director')) return false;

  return true;
});

console.log('\n=== CSE FINAL YEAR TARGET INTERSECTION (India / Worldwide Remote, Non-Senior) ===');
console.log('Total Early-Career / Fresher / Grad / Intern / Unspecified Roles in India or Worldwide Remote:', studentOpportunitiesInIndia.length);
const javaInTarget = studentOpportunitiesInIndia.filter((j: any) => {
  const text = `${j.title} ${j.description || ''}`.toLowerCase();
  return text.includes('java') || text.includes('spring');
});
console.log('Of which explicitly mention Java / Spring:', javaInTarget.length);
