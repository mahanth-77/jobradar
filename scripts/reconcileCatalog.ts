import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

// Check for duplicate job IDs
const idSet = new Set<string>();
let duplicateIds = 0;
for (const j of jobs) {
  if (idSet.has(j.id)) duplicateIds++;
  idSet.add(j.id);
}

// Check for cross-source duplicates: (normalized employer + normalized title + normalized location)
const titleMap = new Map<string, string[]>();
for (const j of jobs) {
  if (j.verificationStatus === 'Closed') continue;
  const key = `${j.employer.toLowerCase().trim()}|${j.title.toLowerCase().trim()}|${j.location.toLowerCase().trim()}`;
  if (!titleMap.has(key)) {
    titleMap.set(key, []);
  }
  titleMap.get(key)!.push(j.id);
}

let duplicateKeys = 0;
let duplicateCount = 0;
for (const [key, list] of titleMap.entries()) {
  if (list.length > 1) {
    duplicateKeys++;
    duplicateCount += (list.length - 1);
  }
}

console.log('Duplicate j.id count:', duplicateIds);
console.log('Same employer + title + location combinations with multiple requisition IDs:', duplicateKeys, 'affecting extra postings:', duplicateCount);

// Sample duplicates
let sample = 0;
for (const [key, list] of titleMap.entries()) {
  if (list.length > 1 && sample < 5) {
    console.log(`Duplicate key "${key}":`, list);
    sample++;
  }
}
