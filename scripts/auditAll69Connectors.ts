import { EMPLOYER_SOURCE_REGISTRY, validateCandidateSource } from '../src/services/registry/sourceRegistry';

async function auditAll69() {
  console.log(`Auditing all ${EMPLOYER_SOURCE_REGISTRY.length} registered live connectors...`);
  let validCount = 0;
  let failingCount = 0;
  let totalJobs = 0;

  for (const s of EMPLOYER_SOURCE_REGISTRY) {
    const res = await validateCandidateSource(s.platform, s.boardToken);
    if (res.isValid) {
      validCount++;
      totalJobs += res.jobCount;
      console.log(`✓ ${s.companyName} (${s.platform}/${s.boardToken}): ${res.jobCount} raw jobs`);
    } else {
      failingCount++;
      console.log(`✗ ${s.companyName} (${s.platform}/${s.boardToken}): FAILED - ${res.error}`);
    }
  }

  console.log('\n--- AUDIT SUMMARY ---');
  console.log(`Total Connectors: ${EMPLOYER_SOURCE_REGISTRY.length}`);
  console.log(`Valid & Active: ${validCount}`);
  console.log(`Failing: ${failingCount}`);
  console.log(`Total Raw Jobs across all valid boards: ${totalJobs}`);
}

auditAll69();
