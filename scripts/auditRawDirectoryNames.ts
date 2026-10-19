import fs from 'fs';

const raw: Array<{ section: string; category: string; name: string }> = JSON.parse(
  fs.readFileSync('scripts/extracted_directory.json', 'utf8')
);

console.log('Total raw entries:', raw.length);

// Check exact duplicate names across sections
const nameMap = new Map<string, Array<{ section: string; category: string }>>();
for (const entry of raw) {
  const norm = entry.name.trim().toLowerCase();
  if (!nameMap.has(norm)) {
    nameMap.set(norm, []);
  }
  nameMap.get(norm)!.push({ section: entry.section, category: entry.category });
}

console.log('Unique raw names (case-insensitive):', nameMap.size);

const duplicates = Array.from(nameMap.entries()).filter(([_, list]) => list.length > 1);
console.log(`Found ${duplicates.length} duplicate names across sections:`);
for (const [name, list] of duplicates) {
  console.log(`- "${name}" appears in:`, list.map(l => `Sec ${l.section}`).join(', '));
}
