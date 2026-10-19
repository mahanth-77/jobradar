import fs from 'fs';
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';

async function verifyAllBoardIdentities() {
  console.log('=== VERIFYING BOARD IDENTITY FOR ALL 69 CONNECTORS ===\n');

  for (const s of EMPLOYER_SOURCE_REGISTRY) {
    let url = '';
    if (s.platform === 'greenhouse') {
      url = `https://boards-api.greenhouse.io/v1/boards/${s.boardToken}/jobs`;
    } else if (s.platform === 'lever') {
      url = `https://api.lever.co/v0/postings/${s.boardToken}?mode=json`;
    } else if (s.platform === 'ashby') {
      url = `https://api.ashbyhq.com/posting-api/job-board/${s.boardToken}`;
    }

    try {
      const res = await fetch(url);
      if (!res.ok) {
        console.log(`[FAIL] ${s.companyName}: HTTP ${res.status}`);
        continue;
      }
      const data = await res.json();
      let jobs: any[] = [];
      if (s.platform === 'lever') {
        jobs = Array.isArray(data) ? data : [];
      } else if (s.platform === 'greenhouse' || s.platform === 'ashby') {
        jobs = Array.isArray(data.jobs) ? data.jobs : [];
      }

      if (jobs.length === 0) {
        console.log(`[EMPTY] ${s.companyName} (${s.platform}/${s.boardToken}): 0 jobs`);
        continue;
      }

      const sample = jobs[0];
      let sampleTitle = sample.title || sample.text || '';
      let sampleLoc = '';
      if (s.platform === 'greenhouse') {
        sampleLoc = sample.location?.name || '';
      } else if (s.platform === 'lever') {
        sampleLoc = sample.categories?.location || '';
      } else if (s.platform === 'ashby') {
        sampleLoc = sample.location || '';
      }

      console.log(`[OK] ${s.companyName} -> board: ${s.boardToken} | Sample: "${sampleTitle}" in "${sampleLoc}"`);
    } catch (e: any) {
      console.log(`[ERR] ${s.companyName}: ${e.message}`);
    }
  }
}

verifyAllBoardIdentities();
