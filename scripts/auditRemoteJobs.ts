import fs from 'fs';
import type { JobListing } from '../src/types/job';

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

const openJobs = jobs.filter(j => j.verificationStatus === 'Verified' || j.verificationStatus === 'Needs recheck');

const indiaRemote = openJobs.filter(j => 
  j.workArrangement === 'remote' && 
  (j.remoteEligibility === 'india_only' || 
   (j.allowedCountries.includes('India') && j.allowedCountries.length === 1) ||
   j.location.toLowerCase().includes('india remote') ||
   j.location.toLowerCase().includes('remote, india') ||
   j.location.toLowerCase().includes('remote - india'))
);

const worldwideRemoteOpenToIndia = openJobs.filter(j => 
  j.workArrangement === 'remote' && 
  (j.remoteEligibility === 'open_worldwide' || 
   (j.allowedCountries.includes('India') && j.allowedCountries.length > 1 && !j.allowedCountries.includes('United States Only')))
);

console.log('=== AUDIT OF INDIA-SPECIFIC REMOTE JOBS ===');
console.log('Count:', indiaRemote.length);
indiaRemote.forEach(j => {
  console.log(`- [${j.employer}] "${j.title}" | loc: "${j.location}" | allowed: ${JSON.stringify(j.allowedCountries)}`);
});

console.log('\n=== AUDIT OF WORLDWIDE REMOTE JOBS OPEN TO INDIA ===');
console.log('Count:', worldwideRemoteOpenToIndia.length);
worldwideRemoteOpenToIndia.slice(0, 15).forEach(j => {
  console.log(`- [${j.employer}] "${j.title}" | loc: "${j.location}" | allowed: ${JSON.stringify(j.allowedCountries)}`);
});
