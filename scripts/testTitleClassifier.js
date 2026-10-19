import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const openJobs = jobs.filter(j => j.verificationStatus === 'Verified');

const sde1Regex = /\b(?:software\s*engineer\s*(?:i\b|1\b|l1\b|ic1\b)|sde\s*(?:i\b|1\b)|software\s*development\s*engineer\s*(?:i\b|1\b)|early\s*career|associate\s*engineer|graduate\s*engineer|graduate\s*trainee|trainee\s*engineer)\b/i;

const matches = openJobs.filter(j => sde1Regex.test(j.title));
console.log('Matches for SDE 1 / Early Career / Associate in open jobs:', matches.length);
matches.forEach(j => {
  console.log(`- [${j.employer}] "${j.title}" (Loc: ${j.location}) -> Level: ${j.experienceLevel} (${j.experienceLabel}), Stated Max: ${j.eligibility.maxExperienceYearsRequired}`);
});
