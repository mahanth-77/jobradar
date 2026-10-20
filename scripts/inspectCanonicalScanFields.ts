import inventory from '../src/data/canonicalCompanyInventory.json';

let withRaw = 0;
let withSwe = 0;
let withEligible = 0;
let withError = 0;
let withMissing = 0;
let withLastScan = 0;

for (const c of inventory as any[]) {
  if (c.rawPostings > 0) withRaw++;
  if (c.relevantSWEPostings > 0) withSwe++;
  if (c.strictlyEligiblePostings > 0) withEligible++;
  if (c.lastScanError) withError++;
  if (c.missingReason) withMissing++;
  if (c.lastSuccessfulScan) withLastScan++;
}

console.log('Total companies:', inventory.length);
console.log('With rawPostings > 0:', withRaw);
console.log('With relevantSWEPostings > 0:', withSwe);
console.log('With strictlyEligiblePostings > 0:', withEligible);
console.log('With lastScanError:', withError);
console.log('With missingReason:', withMissing);
console.log('With lastSuccessfulScan:', withLastScan);
