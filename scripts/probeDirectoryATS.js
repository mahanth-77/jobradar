import fs from 'fs';

const inventory = JSON.parse(fs.readFileSync('src/data/canonicalCompanyInventory.json', 'utf8'));

// Filter out companies that already have LIVE_API
const candidateCompanies = inventory.filter(c => c.integrationStatus !== 'LIVE_API');

console.log(`Auditing ${candidateCompanies.length} candidate companies for public ATS endpoints...`);

// Build candidate tokens for each company
function getCandidateTokens(name) {
  const clean = name.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim();
  const tokens = new Set();
  
  // 1. Pure alphanumeric
  tokens.add(clean.replace(/\s+/g, ''));
  // 2. Hyphenated
  tokens.add(clean.replace(/\s+/g, '-'));
  // 3. First word if multiple words
  const parts = clean.split(/\s+/);
  if (parts.length > 1) {
    tokens.add(parts[0]);
    tokens.add(parts.join(''));
  }
  // 4. Common prefixes/suffixes (e.g. "india", "tech")
  tokens.add(`${parts[0]}tech`);
  tokens.add(`${parts[0]}india`);

  return Array.from(tokens).filter(t => t.length >= 3 && t.length <= 25);
}

// Prepare list to test
const targets = [];
for (const comp of candidateCompanies) {
  const tokens = getCandidateTokens(comp.canonicalName);
  targets.push({
    canonicalName: comp.canonicalName,
    section: comp.directorySections[0] || 'Unknown',
    category: comp.directoryCategories[0] || 'Unknown',
    careersUrl: comp.officialCareersUrl,
    tokens,
  });
}

fs.writeFileSync('scripts/probe_targets.json', JSON.stringify(targets, null, 2));
console.log(`Generated ${targets.length} targets with tokens for probing.`);
