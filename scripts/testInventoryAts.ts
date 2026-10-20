import fs from 'fs';
import inventory from '../src/data/canonicalCompanyInventory.json';
import { validateCandidateSource } from '../src/services/registry/sourceRegistry';

async function testAllAtsInInventory() {
  const atsCompanies = (inventory as any[]).filter(c => 
    ['greenhouse', 'lever', 'ashby', 'smartrecruiters'].includes(c.atsProvider)
  );

  console.log(`Found ${atsCompanies.length} companies with supported ATS platforms in canonical inventory.`);

  for (const c of atsCompanies) {
    const token = c.boardIdentifier || c.canonicalName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const res = await validateCandidateSource(c.atsProvider, token);
    console.log(`${c.canonicalName} (${c.atsProvider} / ${token}): valid=${res.isValid}, count=${res.jobCount}, error=${res.error || 'none'}`);
  }
}

testAllAtsInInventory();
