import fs from 'fs';
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';

const inv = JSON.parse(fs.readFileSync('src/data/canonicalCompanyInventory.json', 'utf8'));
const liveInInv = inv.filter((c: any) => c.integrationStatus === 'LIVE_API');

const registryNames = new Set(EMPLOYER_SOURCE_REGISTRY.map(s => s.companyName.toLowerCase().trim()));

console.log('Comparing 31 LIVE_API in canonical inventory against 69 in sourceRegistry:');
for (const c of liveInInv) {
  const presentInRegistry = registryNames.has(c.canonicalName.toLowerCase().trim());
  console.log(`- ${c.canonicalName}: ${presentInRegistry ? 'PRESENT in sourceRegistry' : 'MISSING from sourceRegistry'}`);
}
