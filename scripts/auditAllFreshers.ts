import fs from 'fs';
import https from 'https';
import type { JobListing } from '../src/types/job';

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const activeJobs = jobs.filter(j => j.verificationStatus === 'Verified');

function getPrimaryCategory(j: JobListing): string {
  if (j.employmentType === 'internship' || j.fresherCategory === 'eligible_internship') {
    return 'eligible_internship';
  }
  if (
    j.fresherCategory === 'confirmed_fresher' ||
    j.experienceLevel === 'fresher_0_yoe' ||
    (j.experienceLevel === '2026_graduate' && j.employmentType !== 'internship')
  ) {
    return 'confirmed_fresher';
  }
  if (j.isExperienceUnspecified === true || j.experienceLevel === 'experience_not_specified') {
    return 'experience_unspecified';
  }
  return 'experienced_junior_review';
}

const fresherJobs = activeJobs.filter(j => getPrimaryCategory(j) === 'confirmed_fresher');

console.log(`Found ${fresherJobs.length} confirmed fresher candidates to audit.\n`);

function probeUrl(url: string): Promise<{ status: number; locationHeader?: string; data?: string }> {
  return new Promise((resolve) => {
    try {
      const u = new URL(url);
      const req = https.get(
        {
          hostname: u.hostname,
          path: u.pathname + u.search,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
            Accept: 'text/html,application/xhtml+xml,application/json',
          },
          timeout: 10000,
        },
        (res) => {
          let body = '';
          res.on('data', (c) => (body += c));
          res.on('end', () =>
            resolve({
              status: res.statusCode || 0,
              locationHeader: res.headers.location,
              data: body.slice(0, 300),
            })
          );
        }
      );
      req.on('error', (e) => resolve({ status: 0, data: e.message }));
      req.on('timeout', () => {
        req.destroy();
        resolve({ status: 408, data: 'Timeout' });
      });
    } catch (err: any) {
      resolve({ status: 0, data: err.message });
    }
  });
}

async function auditAll() {
  const results: any[] = [];

  for (let i = 0; i < fresherJobs.length; i++) {
    const j = fresherJobs[i];
    const targetUrl = j.employerApplyUrl || j.originalSourceUrl;
    const probe = await probeUrl(targetUrl);

    results.push({
      index: i + 1,
      id: j.id,
      title: j.title,
      employer: j.employer,
      location: j.location,
      remoteEligibility: j.remoteEligibility,
      url: targetUrl,
      httpStatus: probe.status,
      experienceLevel: j.experienceLevel,
      expYearsReq: j.eligibility?.maxExperienceYearsRequired,
      descSnippet: (j.description || '').slice(0, 100).replace(/\n/g, ' '),
    });
  }

  console.log(JSON.stringify(results, null, 2));
}

auditAll().catch(console.error);
