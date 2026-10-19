import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

const mgrJobs = jobs.filter((j: any) => 
  j.title.includes('Manager, Field Engineering (Specialist) - HCLS') ||
  j.title.includes('Manager, Engineering - AI/BI')
);

console.log('Manager jobs found:', mgrJobs.length);
mgrJobs.forEach((j: any) => {
  console.log(`Title: ${j.title}`);
  console.log(`Experience Level: ${j.experienceLevel}`);
  console.log(`Eligibility:`, JSON.stringify(j.eligibility, null, 2));
  console.log(`Snippet: ${j.description?.slice(0, 300)}`);
});
