import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

const epicInterns = jobs.filter((j: any) => 
  j.employer === 'Epic Games' && 
  (j.title.toLowerCase().includes('intern') || j.employmentType === 'internship')
);

console.log('Epic Games Internships found:', epicInterns.length);
epicInterns.forEach((j: any) => {
  console.log(`- "${j.title}" | Level: ${j.experienceLevel} | ExpLabel: ${j.experienceLabel} | Quote: "${j.eligibility.sourceQuote}"`);
});
