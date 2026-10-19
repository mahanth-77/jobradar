import fs from 'fs';
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';

const entries = JSON.parse(fs.readFileSync('scripts/extracted_directory.json', 'utf8'));

// Find names that are not yet in EMPLOYER_SOURCE_REGISTRY
const currentEmployersLower = new Set(EMPLOYER_SOURCE_REGISTRY.map(s => s.companyName.toLowerCase()));

const candidatesToProbe = entries.map((e: any) => e.name).filter((name: string) => {
  const nl = name.toLowerCase();
  for (const ce of currentEmployersLower) {
    if (ce.includes(nl) || nl.includes(ce)) return false;
  }
  return true;
});

console.log('Total candidates to probe for public ATS endpoints:', candidatesToProbe.length);

async function testSlug(name: string) {
  // Generate candidate slugs: e.g. "Pure Storage" -> "purestorage", "pure-storage", "pure"
  const clean = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const kebab = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const slugs = Array.from(new Set([clean, kebab])).filter(s => s.length >= 3 && s.length <= 25);

  const results: Array<{ platform: string; slug: string; jobsCount: number }> = [];

  for (const s of slugs) {
    // 1. Greenhouse test
    try {
      const ghRes = await fetch(`https://boards-api.greenhouse.io/v1/boards/${s}/jobs?content=false`, {
        signal: AbortSignal.timeout(3000),
      });
      if (ghRes.status === 200) {
        const data = await ghRes.json();
        if (Array.isArray(data?.jobs) && data.jobs.length > 0) {
          results.push({ platform: 'greenhouse', slug: s, jobsCount: data.jobs.length });
        }
      }
    } catch {}

    // 2. Lever test
    try {
      const levRes = await fetch(`https://api.lever.co/v0/postings/${s}?limit=1`, {
        signal: AbortSignal.timeout(3000),
      });
      if (levRes.status === 200) {
        const data = await levRes.json();
        if (Array.isArray(data) && data.length > 0) {
          results.push({ platform: 'lever', slug: s, jobsCount: data.length });
        }
      }
    } catch {}

    // 3. Ashby test
    try {
      const ashRes = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${s}`, {
        signal: AbortSignal.timeout(3000),
      });
      if (ashRes.status === 200) {
        const data = await ashRes.json();
        if (Array.isArray(data?.jobs) && data.jobs.length > 0) {
          results.push({ platform: 'ashby', slug: s, jobsCount: data.jobs.length });
        }
      }
    } catch {}
  }

  return { name, results };
}

async function main() {
  const found: any[] = [];
  // Probe in batches of 10
  for (let i = 0; i < candidatesToProbe.length; i += 10) {
    const chunk = candidatesToProbe.slice(i, i + 10);
    const res = await Promise.all(chunk.map(testSlug));
    for (const r of res) {
      if (r.results.length > 0) {
        console.log(`FOUND: ${r.name} ->`, r.results);
        found.push(r);
      }
    }
  }
  fs.writeFileSync('scripts/probed_new_ats.json', JSON.stringify(found, null, 2));
}

main().catch(console.error);
