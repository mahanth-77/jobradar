import * as fs from 'fs';
import type { JobListing } from '../src/types/job';
import { isTargetEligibleRole } from '../src/services/verification/eligibilityClassifier';

const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));
const targetJobs = jobs.filter(j => isTargetEligibleRole(j));

export function extractOriginalPostingDate(job: JobListing): {
  postingDate: string | null;
  ageDays: number | null;
  source: 'ats_released_date' | 'ats_created_at' | 'unknown';
} {
  const meta = job.rawMetadata || {};
  const now = new Date('2026-10-20T20:00:00.000Z').getTime();

  // 1. SmartRecruiters releasedDate
  if (meta.releasedDate && typeof meta.releasedDate === 'string') {
    const d = new Date(meta.releasedDate);
    if (!isNaN(d.getTime())) {
      const ageDays = Math.floor((now - d.getTime()) / (1000 * 60 * 60 * 24));
      return {
        postingDate: d.toISOString().slice(0, 10),
        ageDays: Math.max(0, ageDays),
        source: 'ats_released_date'
      };
    }
  }

  // 2. Lever / Ashby createdAt timestamp or date string
  if (meta.createdAt) {
    let d: Date;
    if (typeof meta.createdAt === 'number') {
      d = new Date(meta.createdAt);
    } else {
      d = new Date(meta.createdAt as string);
    }
    if (!isNaN(d.getTime())) {
      const ageDays = Math.floor((now - d.getTime()) / (1000 * 60 * 60 * 24));
      return {
        postingDate: d.toISOString().slice(0, 10),
        ageDays: Math.max(0, ageDays),
        source: 'ats_created_at'
      };
    }
  }

  // If source ATS did not provide a creation or release timestamp, do NOT manufacture one!
  return {
    postingDate: null,
    ageDays: null,
    source: 'unknown'
  };
}

let withAtsDate = 0;
let withoutAtsDate = 0;
const ageBuckets = {
  lessThan7d: 0,
  d7to30: 0,
  d30to60: 0,
  over60d: 0,
  unknown: 0
};

targetJobs.forEach(j => {
  const res = extractOriginalPostingDate(j);
  if (res.postingDate) {
    withAtsDate++;
    if (res.ageDays! < 7) ageBuckets.lessThan7d++;
    else if (res.ageDays! <= 30) ageBuckets.d7to30++;
    else if (res.ageDays! <= 60) ageBuckets.d30to60++;
    else ageBuckets.over60d++;
  } else {
    withoutAtsDate++;
    ageBuckets.unknown++;
  }
});

console.log(`=== HONEST POSTING DATE AUDIT ===`);
console.log(`Total target feed roles: ${targetJobs.length}`);
console.log(`With verified ATS original posting date: ${withAtsDate} (${((withAtsDate/targetJobs.length)*100).toFixed(1)}%)`);
console.log(`Without source posting date (honest unknown): ${withoutAtsDate} (${((withoutAtsDate/targetJobs.length)*100).toFixed(1)}%)`);
console.log('Posting age distribution based STRICTLY on true source dates:', ageBuckets);
