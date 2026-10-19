import fs from 'fs';
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';

const raw: Array<{ section: string; category: string; name: string }> = JSON.parse(
  fs.readFileSync('scripts/extracted_directory.json', 'utf8')
);

// Map of lower-cased directory names
const dirNames = new Set(raw.map(r => r.name.toLowerCase().trim()));

console.log('Total live connectors in sourceRegistry:', EMPLOYER_SOURCE_REGISTRY.length);

const directoryMatched: typeof EMPLOYER_SOURCE_REGISTRY = [];
const nonDirectoryConnectors: typeof EMPLOYER_SOURCE_REGISTRY = [];

for (const conn of EMPLOYER_SOURCE_REGISTRY) {
  const empLower = conn.companyName.toLowerCase().trim();
  const exactMatch = dirNames.has(empLower);
  const partialMatch = raw.find(r => {
    const rn = r.name.toLowerCase().trim();
    return rn === empLower || rn.includes(empLower) || empLower.includes(rn);
  });

  if (exactMatch || partialMatch) {
    directoryMatched.push(conn);
  } else {
    nonDirectoryConnectors.push(conn);
  }
}

console.log(`\nMatched to User Directory: ${directoryMatched.length}`);
directoryMatched.forEach(c => console.log(`  - ${c.companyName} (${c.platform})`));

console.log(`\nOther Verified Employers / Remote / AI Connectors: ${nonDirectoryConnectors.length}`);
nonDirectoryConnectors.forEach(c => console.log(`  - ${c.companyName} (${c.platform})`));
