import * as fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

const active = jobs.filter((j: any) => j.verificationStatus === 'Verified');
const fresher = active.filter((j: any) => j.fresherCategory === 'confirmed_fresher_new_grad');
const yoe0to2 = active.filter((j: any) => j.fresherCategory === 'confirmed_0_to_2_yoe');
const internships = active.filter((j: any) => j.fresherCategory === 'eligible_internship');
const indiaJobs = active.filter((j: any) => j.allowedCountries?.includes('India'));

console.log('=== SUMMARY OF DISCOVERED OPPORTUNITIES ===');
console.log('Total Active Jobs:', active.length);
console.log('Confirmed Fresher:', fresher.length);
console.log('Confirmed 0-2 YOE:', yoe0to2.length);
console.log('Eligible Internships:', internships.length);
console.log('India Open Jobs:', indiaJobs.length);

console.log('\n--- SAMPLE CONFIRMED FRESHER ROLES ---');
console.log(fresher.slice(0, 5).map((j: any) => ({
  title: j.title,
  employer: j.employer,
  location: j.location,
  url: j.employerApplyUrl || j.originalSourceUrl
})));

console.log('\n--- SAMPLE CONFIRMED 0-2 YOE ROLES ---');
console.log(yoe0to2.slice(0, 5).map((j: any) => ({
  title: j.title,
  employer: j.employer,
  location: j.location,
  url: j.employerApplyUrl || j.originalSourceUrl
})));

console.log('\n--- SAMPLE ELIGIBLE INTERNSHIPS (INDIA) ---');
console.log(internships.filter((j: any) => j.allowedCountries?.includes('India')).slice(0, 5).map((j: any) => ({
  title: j.title,
  employer: j.employer,
  location: j.location,
  url: j.employerApplyUrl || j.originalSourceUrl
})));

console.log('\n--- SAMPLE BOSCH JOBS IN INDIA ---');
const boschJobs = active.filter((j: any) => j.employer === 'Bosch');
console.log('Total Bosch Active Technical Jobs:', boschJobs.length);
console.log(boschJobs.slice(0, 5).map((j: any) => ({
  title: j.title,
  location: j.location,
  category: j.fresherCategory,
  url: j.employerApplyUrl || j.originalSourceUrl
})));
