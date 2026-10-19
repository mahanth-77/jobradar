import fs from 'fs';

const targets = JSON.parse(fs.readFileSync('scripts/probe_targets.json', 'utf8'));
const prioritizedSections = new Set(['B', 'C', 'D', 'J', 'L', 'M']);
const focusedTargets = targets.filter(t => prioritizedSections.has(t.section));

console.log(`Focused probe on ${focusedTargets.length} Indian tech/SaaS companies (concurrent)...`);

async function testGreenhouse(token) {
  try {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2500),
    });
    if (res.status === 200) {
      const data = await res.json();
      if (data && Array.isArray(data.jobs) && data.jobs.length > 0) {
        return { platform: 'greenhouse', token, jobCount: data.jobs.length, sampleJob: data.jobs[0].title, location: data.jobs[0].location?.name };
      }
    }
  } catch {}
  return null;
}

async function testLever(token) {
  try {
    const res = await fetch(`https://api.lever.co/v0/postings/${token}?mode=json`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2500),
    });
    if (res.status === 200) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return { platform: 'lever', token, jobCount: data.length, sampleJob: data[0].text, location: data[0].categories?.location };
      }
    }
  } catch {}
  return null;
}

async function testAshby(token) {
  try {
    const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${token}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2500),
    });
    if (res.status === 200) {
      const data = await res.json();
      if (data && Array.isArray(data.jobs) && data.jobs.length > 0) {
        return { platform: 'ashby', token, jobCount: data.jobs.length, sampleJob: data.jobs[0].title, location: data.jobs[0].location };
      }
    }
  } catch {}
  return null;
}

async function probeTarget(target) {
  for (const token of target.tokens) {
    let match = await testGreenhouse(token);
    if (match) return { company: target.canonicalName, section: target.section, careersUrl: target.careersUrl, ...match };

    match = await testLever(token);
    if (match) return { company: target.canonicalName, section: target.section, careersUrl: target.careersUrl, ...match };

    match = await testAshby(token);
    if (match) return { company: target.canonicalName, section: target.section, careersUrl: target.careersUrl, ...match };
  }
  return null;
}

async function runAll() {
  const BATCH_SIZE = 10;
  const verifiedMatches = [];

  for (let i = 0; i < focusedTargets.length; i += BATCH_SIZE) {
    const batch = focusedTargets.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map(probeTarget));
    for (const r of results) {
      if (r) {
        console.log(`[DISCOVERED] ${r.company} (${r.platform}): token="${r.token}", ${r.jobCount} jobs, sample="${r.sampleJob}"`);
        verifiedMatches.push(r);
      }
    }
  }

  console.log(`\n=== PROBE COMPLETE: Found ${verifiedMatches.length} candidate endpoints ===`);
  fs.writeFileSync('scripts/discovered_endpoints.json', JSON.stringify(verifiedMatches, null, 2));
}

runAll();
