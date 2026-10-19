import * as fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

// Filter active verified jobs
const active = jobs.filter((j: any) => j.verificationStatus === 'Verified' && !j.isSampleData);

// Check India eligibility
function isIndiaOpen(j: any) {
  const locLower = (j.location || '').toLowerCase();
  const allowed = j.allowedCountries || [];
  return (
    allowed.includes('India') ||
    j.remoteEligibility === 'open_worldwide' ||
    j.remoteEligibility === 'india_only' ||
    /\b(?:india|bengaluru|bangalore|hyderabad|pune|gurgaon|gurugram|noida|chennai|mumbai|delhi|new delhi|mohali|chandigarh|ahmedabad|kochi|kolkata|coimbatore)\b/i.test(locLower)
  );
}

// Check entry-level (fresher / 2026 / 0-2 YOE) - excluding 3+ YOE senior roles
function isEntryLevel(j: any) {
  if (j.fresherCategory === 'not_fresher_eligible') return false;
  if (j.experienceLevel === 'experienced_3_plus_yoe') return false;
  if (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) return false;

  return (
    j.fresherCategory === 'confirmed_fresher_new_grad' ||
    j.fresherCategory === 'confirmed_0_to_2_yoe' ||
    j.experienceLevel === '2026_graduate' ||
    j.experienceLevel === 'fresher_0_yoe' ||
    j.experienceLevel === '0_to_1_yoe' ||
    j.experienceLevel === '1_to_2_yoe'
  );
}

// Check Java / Spring Boot relevance
function isJavaRole(j: any) {
  const t = (j.title || '').toLowerCase();
  const d = (j.description || '').toLowerCase();
  const tags = (j.tags || []).map((x: string) => x.toLowerCase());
  return (
    j.category === 'java_backend' ||
    tags.includes('java / spring') ||
    /\b(?:java|spring\s*boot|spring\s*framework|jvm)\b/i.test(t) ||
    (/\bjava\b/i.test(d) && /\b(?:spring|backend|api|rest)\b/i.test(d))
  );
}

// Check Backend or general SWE
function isBackendOrSwe(j: any) {
  const t = (j.title || '').toLowerCase();
  return (
    j.category === 'java_backend' ||
    j.category === 'backend_developer' ||
    j.category === 'software_engineer' ||
    j.category === 'fullstack_developer' ||
    /\b(?:software\s*engineer|sde|backend|back-end|developer)\b/i.test(t)
  );
}

const indiaActive = active.filter(isIndiaOpen);
console.log('Total Active Jobs in India / Worldwide Remote:', indiaActive.length);

// 1. Full-time, India open, Confirmed Entry (0-2 YOE or Fresher)
const fullTimeEntryIndia = indiaActive.filter(j => j.employmentType !== 'internship' && isEntryLevel(j) && isBackendOrSwe(j));
console.log('\n--- Full-Time Entry SWE (India Open, Confirmed Fresher or 0-2 YOE) ---');
console.log('Count:', fullTimeEntryIndia.length);
console.log(fullTimeEntryIndia.map(j => ({
  id: j.id,
  title: j.title,
  employer: j.employer,
  location: j.location,
  category: j.category,
  fresherCategory: j.fresherCategory,
  isJava: isJavaRole(j),
  url: j.employerApplyUrl || j.originalSourceUrl
})));

// 2. Full-time, India open, Java/Spring Boot
const javaIndia = indiaActive.filter(j => isJavaRole(j));
console.log('\n--- All Java / Spring Boot in India ---');
console.log('Count:', javaIndia.length);
console.log(javaIndia.map(j => ({
  id: j.id,
  title: j.title,
  employer: j.employer,
  location: j.location,
  fresherCategory: j.fresherCategory,
  url: j.employerApplyUrl || j.originalSourceUrl
})));

// 3. Internships in India (SWE only)
const sweInternshipsIndia = indiaActive.filter(j =>
  (j.employmentType === 'internship' || j.fresherCategory === 'eligible_internship') &&
  !/\b(?:procurement|manufacturing|mechanical|civil|chemical|supply chain|purchasing|buyer|sales|marketing)\b/i.test(j.title)
);
console.log('\n--- SWE Internships Open in India ---');
console.log('Count:', sweInternshipsIndia.length);
console.log(sweInternshipsIndia.map(j => ({
  id: j.id,
  title: j.title,
  employer: j.employer,
  location: j.location,
  url: j.employerApplyUrl || j.originalSourceUrl
})));
