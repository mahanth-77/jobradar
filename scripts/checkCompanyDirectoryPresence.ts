import fs from 'fs';
import inventory from '../src/data/canonicalCompanyInventory.json';
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';

const rawEntries: Array<{ section: string; category: string; name: string }> = 
  JSON.parse(fs.readFileSync('scripts/extracted_directory.json', 'utf8'));

console.log('Raw directory entries:', rawEntries.length);
console.log('Canonical inventory entries:', inventory.length);

// Check if Stripe, etc. are in rawEntries
for (const testName of ['Stripe', 'Cloudflare', 'OpenAI', 'Anthropic', 'Datadog', 'Amazon', 'Google']) {
  const inRaw = rawEntries.find(r => r.name.toLowerCase().includes(testName.toLowerCase()));
  const inInv = (inventory as any[]).find(c => c.canonicalName.toLowerCase().includes(testName.toLowerCase()));
  console.log(`${testName}: inRaw = ${inRaw ? inRaw.name : 'NO'}, inInv = ${inInv ? inInv.canonicalName : 'NO'}`);
}
