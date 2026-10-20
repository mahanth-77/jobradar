import fs from 'fs';
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';
import inventory from '../src/data/canonicalCompanyInventory.json';

const manifest = JSON.parse(fs.readFileSync('public/data/latest-manifest.json', 'utf-8'));
const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf-8'));

console.log('=== CURRENT BASELINE VERIFICATION ===');
console.log('Manifest:', manifest);
console.log('Inventory Canonical Companies:', inventory.length);

const liveApiInInventory = inventory.filter(c => c.integrationStatus === 'LIVE_API');
const manualInInventory = inventory.filter(c => c.integrationStatus === 'CAREERS_LINK_ONLY');
console.log('Inventory LIVE_API:', liveApiInInventory.length);
console.log('Inventory CAREERS_LINK_ONLY:', manualInInventory.length);

console.log('Total Sources in EMPLOYER_SOURCE_REGISTRY:', EMPLOYER_SOURCE_REGISTRY.length);
const verifiedSources = EMPLOYER_SOURCE_REGISTRY.filter(s => s.verifiedWorking);
console.log('Verified Working Sources in Registry:', verifiedSources.length);

const platformCounts: Record<string, number> = {};
EMPLOYER_SOURCE_REGISTRY.forEach(s => {
  platformCounts[s.platform] = (platformCounts[s.platform] || 0) + 1;
});
console.log('Registry Platforms:', platformCounts);

console.log('Total Jobs in latest-jobs.json:', jobs.length);
const activeJobs = jobs.filter(j => j.verificationStatus === 'Verified');
const closedJobs = jobs.filter(j => j.verificationStatus === 'Closed');
console.log('Active Jobs:', activeJobs.length);
console.log('Closed Jobs:', closedJobs.length);

// Target-eligible count calculation
let targetEligible = 0;
for (const j of jobs) {
  if (j.verificationStatus === 'Closed') continue;
  if (j.experienceLevel === 'experienced_3_plus_yoe') continue;
  if (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 2) continue;
  if (j.fresherCategory === 'not_fresher_eligible') continue;
  targetEligible++;
}
console.log('Calculated Target-Eligible Software Jobs:', targetEligible);
