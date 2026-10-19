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

const indiaJobs = active.filter(isIndiaOpen);

const javaHits: any[] = [];
for (const j of indiaJobs) {
  const t = (j.title || '').toLowerCase();
  const d = (j.description || '').toLowerCase();
  if (t.includes('java') || t.includes('spring') || d.includes('java') || d.includes('spring')) {
    javaHits.push({
      id: j.id,
      title: j.title,
      employer: j.employer,
      location: j.location,
      employmentType: j.employmentType,
      fresherCategory: j.fresherCategory,
      experienceLevel: j.experienceLevel,
      url: j.employerApplyUrl || j.originalSourceUrl
    });
  }
}

console.log('Total Java/Spring hits open to India:', javaHits.length);
const byFresherCat: Record<string, number> = {};
for (const j of javaHits) {
  byFresherCat[j.fresherCategory] = (byFresherCat[j.fresherCategory] || 0) + 1;
}
console.log('Breakdown by fresherCategory:', byFresherCat);

console.log('\n--- CONFIRMED FRESHER / 0-2 YOE / INTERN JAVA HITS ---');
const entryJava = javaHits.filter(j => j.fresherCategory === 'confirmed_fresher_new_grad' || j.fresherCategory === 'confirmed_0_to_2_yoe' || j.fresherCategory === 'eligible_internship');
console.log(entryJava);

console.log('\n--- UNSPECIFIED JAVA HITS (Candidate for manual review) ---');
const unspecifiedJava = javaHits.filter(j => j.fresherCategory === 'experience_not_specified');
console.log('Unspecified Java count:', unspecifiedJava.length);
console.log(unspecifiedJava.slice(0, 10));
