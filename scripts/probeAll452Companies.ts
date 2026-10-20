import fs from 'fs';
import inventory from '../src/data/canonicalCompanyInventory.json';
import { validateCandidateSource, ATSPlatform } from '../src/services/registry/sourceRegistry';

async function main() {
  console.log(`Analyzing all ${inventory.length} canonical companies...`);

  // Normalize slug helpers
  function getSlugs(name: string): string[] {
    const clean = name.toLowerCase()
      .replace(/\(.*?\)/g, '')
      .trim();
    const slug1 = clean.replace(/[^a-z0-9]/g, '');
    const slug2 = clean.replace(/[^a-z0-9]+/g, '-');
    const slug3 = clean.replace(/[^a-z0-9]+/g, '_');
    return Array.from(new Set([slug1, slug2, slug3])).filter(s => s.length >= 2);
  }

  const platforms: ATSPlatform[] = ['greenhouse', 'lever', 'ashby', 'smartrecruiters'];
  const candidates: Array<{ company: any; platform: ATSPlatform; token: string }> = [];

  for (const c of inventory as any[]) {
    // If already has boardIdentifier, test it
    if (c.boardIdentifier && platforms.includes(c.atsProvider)) {
      candidates.push({ company: c, platform: c.atsProvider, token: c.boardIdentifier });
      continue;
    }

    // Try slug derived from name
    const slugs = getSlugs(c.canonicalName);
    for (const slug of slugs) {
      if (c.atsProvider && platforms.includes(c.atsProvider)) {
        candidates.push({ company: c, platform: c.atsProvider, token: slug });
      }
    }
  }

  console.log(`Generated ${candidates.length} candidate checks.`);
}

main();
