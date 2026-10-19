import fs from 'fs';
import type { JobListing } from '../src/types/job';

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const activeJobs = jobs.filter(j => j.verificationStatus === 'Verified');

// Filter for India eligible or Worldwide remote
const indiaJobs = activeJobs.filter(j => {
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

  return isIndiaLoc || isWorldwide || isIndiaRemote || allowedHasIndia;
});

console.log(`Total Active India/Worldwide-Remote Jobs: ${indiaJobs.length}`);

// Match Java / Spring Boot / Backend / SWE
const javaOrBackend = indiaJobs.filter(j => {
  const text = `${j.title} ${j.category} ${j.tags.join(' ')} ${j.description}`.toLowerCase();
  const isJava = /\b(?:java|spring\s*boot|spring\s*framework|jvm)\b/i.test(text);
  const isBackend = /\b(?:backend|back-end|api|server|microservices|distributed\s+systems)\b/i.test(text);
  const isSwe = j.category === 'backend_developer' || j.category === 'full_stack' || j.category === 'software_engineer';
  return isJava || isBackend || isSwe;
});

console.log(`Total Java/Backend/SWE Active India/Worldwide-Remote Jobs: ${javaOrBackend.length}\n`);

// Group by mutually exclusive candidate tiers
const tiers = {
  confirmed_fresher: [] as JobListing[],
  junior_0_to_2_yoe: [] as JobListing[],
  requires_prior_experience: [] as JobListing[],
  experience_unspecified: [] as JobListing[],
  student_internship: [] as JobListing[],
};

for (const j of javaOrBackend) {
  // 1. Internships
  if (j.employmentType === 'internship' || j.fresherCategory === 'eligible_internship') {
    tiers.student_internship.push(j);
    continue;
  }
  // 2. Confirmed fresher 0 YOE
  if (
    j.id !== 'src-gh-stripe-6176758' &&
    (j.fresherCategory === 'confirmed_fresher' ||
      j.experienceLevel === 'fresher_0_yoe' ||
      (j.experienceLevel === '2026_graduate' && j.employmentType !== 'internship'))
  ) {
    tiers.confirmed_fresher.push(j);
    continue;
  }
  // 3. 0-2 YOE compatible
  const yoeReq = j.eligibility?.maxExperienceYearsRequired;
  const is0To2 =
    j.experienceLevel === '0_to_1_yoe' ||
    j.experienceLevel === '1_to_2_yoe' ||
    (yoeReq !== undefined && yoeReq <= 2 && yoeReq >= 0);
  if (is0To2) {
    tiers.junior_0_to_2_yoe.push(j);
    continue;
  }
  // 4. Experience not specified
  if (j.isExperienceUnspecified || j.experienceLevel === 'experience_not_specified') {
    tiers.experience_unspecified.push(j);
    continue;
  }
  // 5. Requires prior experience (2+ years or senior)
  tiers.requires_prior_experience.push(j);
}

console.log('=== CANDIDATE TIER BREAKDOWN FOR JAVA/BACKEND/SWE IN INDIA/WORLDWIDE ===');
console.log(`1. Confirmed Fresher / 2026 Graduate: ${tiers.confirmed_fresher.length}`);
tiers.confirmed_fresher.forEach(j => console.log(`   - [${j.employer}] ${j.title} (${j.location}) -> ${j.employerApplyUrl || j.originalSourceUrl}`));

console.log(`\n2. 0–2 Years Explicit Compatible Requirements: ${tiers.junior_0_to_2_yoe.length}`);
tiers.junior_0_to_2_yoe.slice(0, 5).forEach(j => console.log(`   - [${j.employer}] ${j.title} (${j.location}) [${j.experienceLabel}] -> ${j.employerApplyUrl || j.originalSourceUrl}`));

console.log(`\n3. Student Internship Requiring Current Enrollment: ${tiers.student_internship.length}`);
tiers.student_internship.slice(0, 5).forEach(j => console.log(`   - [${j.employer}] ${j.title} (${j.location}) -> ${j.employerApplyUrl || j.originalSourceUrl}`));

console.log(`\n4. Experience Not Specified (Review Required): ${tiers.experience_unspecified.length}`);
tiers.experience_unspecified.slice(0, 5).forEach(j => console.log(`   - [${j.employer}] ${j.title} (${j.location}) -> ${j.employerApplyUrl || j.originalSourceUrl}`));

console.log(`\n5. Requires Prior Experience (2+ YOE / Senior): ${tiers.requires_prior_experience.length}`);
tiers.requires_prior_experience.slice(0, 5).forEach(j => console.log(`   - [${j.employer}] ${j.title} (${j.location}) [${j.experienceLabel}] -> ${j.employerApplyUrl || j.originalSourceUrl}`));

const sum = tiers.confirmed_fresher.length + tiers.junior_0_to_2_yoe.length + tiers.requires_prior_experience.length + tiers.experience_unspecified.length + tiers.student_internship.length;
console.log(`\nSum of all tiers: ${sum} | Total Java/Backend/SWE: ${javaOrBackend.length} | Match? ${sum === javaOrBackend.length}`);
