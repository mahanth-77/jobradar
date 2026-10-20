import inventory from '../src/data/canonicalCompanyInventory.json';
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';

console.log('Total in inventory:', inventory.length);
console.log('Total in EMPLOYER_SOURCE_REGISTRY:', EMPLOYER_SOURCE_REGISTRY.length);

const invMap = new Map<string, any>();
for (const c of inventory as any[]) {
  invMap.set(c.canonicalName.toLowerCase().trim(), c);
  for (const alias of c.aliases || []) {
    invMap.set(alias.toLowerCase().trim(), c);
  }
  for (const orig of c.originalNames || []) {
    invMap.set(orig.toLowerCase().trim(), c);
  }
}

let matched = 0;
let unmatched = [];

for (const s of EMPLOYER_SOURCE_REGISTRY) {
  const norm = s.companyName.toLowerCase().trim();
  if (invMap.has(norm)) {
    matched++;
  } else {
    unmatched.push(s.companyName);
  }
}

console.log(`EMPLOYER_SOURCE_REGISTRY matching canonical directory: ${matched}/${EMPLOYER_SOURCE_REGISTRY.length}`);
console.log('Unmatched companies from EMPLOYER_SOURCE_REGISTRY:', unmatched);
