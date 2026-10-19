import * as fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

const active = jobs.filter((j: any) => j.verificationStatus === 'Verified' && !j.isSampleData);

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

function isJava(j: any) {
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

const indiaActive = active.filter(isIndiaOpen);
const javaJobs = indiaActive.filter(isJava);

console.log('Total Java / Spring Boot jobs open to India:', javaJobs.length);
for (const j of javaJobs) {
  console.log({
    id: j.id,
    title: j.title,
    employer: j.employer,
    location: j.location,
    experienceLevel: j.experienceLevel,
    fresherCategory: j.fresherCategory,
    summary: j.eligibility?.summary,
    url: j.employerApplyUrl || j.originalSourceUrl
  });
}
