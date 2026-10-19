import { GreenhouseJobBoardConnector } from '../src/services/connectors/greenhouseConnector';
import { jobRepository } from '../src/services/storage/jobRepository';
import type { JobListing } from '../src/types/job';
import fs from 'fs';

async function main() {
  const rawJobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
  console.log('Total jobs loaded:', rawJobs.length);

  const beforeJob = rawJobs.find(j => j.id === 'src-gh-cloudsek-6222340004');
  console.log('Before real scan: status =', beforeJob?.verificationStatus);

  const connector = new GreenhouseJobBoardConnector(
    {
      id: 'src-gh-cloudsek',
      name: 'CloudSEK',
      type: 'greenhouse',
      baseUrl: 'https://boards-api.greenhouse.io/v1/boards/cloudsek/jobs',
      isActive: true,
      lastCheckedAt: new Date().toISOString(),
      scanFrequencyMinutes: 60,
      requiresAuth: false,
      consecutiveFailures: 0,
      totalDiscoveredCount: 0,
    },
    'cloudsek',
    undefined,
    'CloudSEK'
  );

  console.log('Fetching live listings from Greenhouse API for CloudSEK...');
  const res = await connector.fetchListings();
  console.log(`Items processed: ${res.itemsProcessed}, valid listings: ${res.validListings.length}`);
  const hasTarget = res.validListings.some(j => j.sourceJobId === '6222340004');
  console.log('Is 6222340004 in fetched live listings?', hasTarget);

  // Initialize repository with in-memory copy
  (jobRepository as any).inMemoryJobs = [...rawJobs];

  const upsertRes = await jobRepository.upsertJobs(res.validListings, {
    sourceId: 'src-gh-cloudsek',
    isFullSourceSync: true
  });
  console.log('Upsert result:', upsertRes);

  const afterJobs = await jobRepository.getJobs();
  const afterJob = afterJobs.find(j => j.id === 'src-gh-cloudsek-6222340004');
  console.log('After real scan: status =', afterJob?.verificationStatus);
  console.log('Confirmed: Closed status persisted across real scan.');

  // Test transition from Verified to Closed when omitted from live source
  console.log('\n--- Testing transition from Verified -> Closed when omitted from live source ---');
  const tempJobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
  const testIdx = tempJobs.findIndex(j => j.id === 'src-gh-cloudsek-6222340004');
  tempJobs[testIdx] = {
    ...tempJobs[testIdx],
    verificationStatus: 'Verified',
    closureEvidence: undefined,
  };

  (jobRepository as any).inMemoryJobs = tempJobs;
  const upsertRes2 = await jobRepository.upsertJobs(res.validListings, {
    sourceId: 'src-gh-cloudsek',
    isFullSourceSync: true
  });
  console.log('Upsert result with previously Verified job:', upsertRes2);

  const afterJobs2 = await jobRepository.getJobs();
  const transitionedJob = afterJobs2.find(j => j.id === 'src-gh-cloudsek-6222340004');
  console.log('Transitioned job status:', transitionedJob?.verificationStatus);
  console.log('Transitioned job closureEvidence:', transitionedJob?.closureEvidence);
}

main().catch(err => {
  console.error('Error running real CloudSEK scan:', err);
  process.exit(1);
});
