import fs from 'fs';
import type { JobListing } from '../src/types/job';

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

const fresherJobs = jobs.filter(j => 
  (j.verificationStatus === 'Verified' || j.verificationStatus === 'Needs recheck') &&
  !j.isExperienceUnspecified &&
  (j.experienceLevel === '2026_graduate' ||
   j.experienceLevel === 'fresher_0_yoe' ||
   j.experienceLevel === '0_to_1_yoe' ||
   j.experienceLevel === '1_to_2_yoe' ||
   j.eligibility.accepts2026Grads ||
   j.eligibility.acceptsFreshers)
);

console.log(`Auditing all ${fresherJobs.length} active fresher-claimed jobs...`);

const seniorKeywords = ['senior', 'staff', 'principal', 'lead', 'director', 'vp', 'head of', 'manager', 'architect'];

const suspicious: any[] = [];

for (const j of fresherJobs) {
  const t = j.title.toLowerCase();
  const hasSeniorWord = seniorKeywords.some(k => t.includes(k) && !t.includes('assistant'));
  const hasHighExp = (j.eligibility.minExperienceYearsRequired && j.eligibility.minExperienceYearsRequired > 2) ||
                     (j.eligibility.maxExperienceYearsRequired && j.eligibility.maxExperienceYearsRequired > 2);
  
  if (hasSeniorWord || hasHighExp) {
    suspicious.push({
      id: j.id,
      employer: j.employer,
      title: j.title,
      level: j.experienceLevel,
      minExp: j.eligibility.minExperienceYearsRequired,
      maxExp: j.eligibility.maxExperienceYearsRequired,
      summary: j.eligibility.summary
    });
  }
}

console.log(`Found ${suspicious.length} suspicious roles in fresher tier:`);
suspicious.forEach(s => console.log(s));
