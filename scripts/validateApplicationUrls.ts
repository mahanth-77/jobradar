import fs from 'fs';
import { verifyJobUrl } from '../src/services/verification/urlVerifier';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const activeJobs = jobs.filter((j: any) => j.verificationStatus === 'Verified');

// Pick 1 representative job from each of the 47 companies
const companySample = new Map<string, any>();
for (const j of activeJobs) {
  if (!companySample.has(j.employer)) {
    companySample.set(j.employer, j);
  }
}

async function run() {
  console.log(`Auditing representative application URLs across ${companySample.size} active employers...`);
  
  let confirmedCount = 0;
  let patternOnlyCount = 0;
  let botProtectedCount = 0;
  let timeoutCount = 0;
  let errorCount = 0;

  for (const [employer, job] of companySample.entries()) {
    const url = job.employerApplyUrl || job.originalSourceUrl;
    try {
      const res = await fetch(url, {
        method: 'HEAD',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        },
        signal: AbortSignal.timeout(5000),
        redirect: 'follow'
      });

      if (res.status === 200 || res.status === 302 || res.status === 301) {
        confirmedCount++;
        console.log(`✓ [${employer}] HTTP ${res.status}: ${url.slice(0, 70)}`);
      } else if (res.status === 403) {
        botProtectedCount++;
        console.log(`🛡 [${employer}] HTTP 403 (WAF Protected): ${url.slice(0, 70)}`);
      } else if (res.status === 404 || res.status === 410) {
        console.log(`❌ [${employer}] HTTP ${res.status} (Not Found): ${url.slice(0, 70)}`);
        errorCount++;
      } else {
        patternOnlyCount++;
        console.log(`ℹ [${employer}] HTTP ${res.status}: ${url.slice(0, 70)}`);
      }
    } catch (err: any) {
      if (err.name === 'TimeoutError' || err.message?.includes('timeout')) {
        timeoutCount++;
        console.log(`⏳ [${employer}] Timeout: ${url.slice(0, 70)}`);
      } else {
        errorCount++;
        console.log(`⚠ [${employer}] Error: ${err.message}`);
      }
    }
  }

  console.log('\n=== URL AUDIT RESULTS ===');
  console.log('Confirmed 200/Redirect Reachable:', confirmedCount);
  console.log('Bot-Protected (HTTP 403 / Cloudflare):', botProtectedCount);
  console.log('Timeouts:', timeoutCount);
  console.log('Other Errors:', errorCount);
}

run();
