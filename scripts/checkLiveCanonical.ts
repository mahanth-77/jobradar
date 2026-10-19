import fs from 'fs';

const inv = JSON.parse(fs.readFileSync('src/data/canonicalCompanyInventory.json', 'utf8'));
const live = inv.filter((c: any) => c.integrationStatus === 'LIVE_API');

console.log('LIVE_API entries in canonicalCompanyInventory.json:', live.length);
live.forEach((c: any) => console.log(`  - ${c.canonicalName} (${c.atsProvider} / ${c.boardIdentifier})`));
