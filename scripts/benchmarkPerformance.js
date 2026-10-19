import fs from 'fs';
import zlib from 'zlib';
import { performance } from 'perf_hooks';

const raw = fs.readFileSync('public/data/latest-jobs.json');
const gzipped = zlib.gzipSync(raw);

console.log('=== PAYLOAD SIZES ===');
console.log('latest-jobs.json Raw Size: ' + (raw.length / (1024 * 1024)).toFixed(2) + ' MB (' + raw.length.toLocaleString() + ' bytes)');
console.log('latest-jobs.json Gzip Size: ' + (gzipped.length / 1024).toFixed(2) + ' KB (' + gzipped.length.toLocaleString() + ' bytes)');

const t0 = performance.now();
const jobs = JSON.parse(raw.toString('utf8'));
const t1 = performance.now();
console.log('\n=== PARSING & FILTERING PERFORMANCE ===');
console.log('Total jobs parsed: ' + jobs.length);
console.log('JSON.parse duration: ' + (t1 - t0).toFixed(2) + ' ms');

// Benchmark search filter
const tSearch0 = performance.now();
const searchMatches = jobs.filter(j => j.title.toLowerCase().includes('software') || (j.description && j.description.toLowerCase().includes('software')));
const tSearch1 = performance.now();
console.log('Search query filter ("software", ' + jobs.length + ' records): ' + (tSearch1 - tSearch0).toFixed(2) + ' ms (' + searchMatches.length + ' matches)');

// Benchmark multi-predicate filter (Fresher + India)
const tFilter0 = performance.now();
const fresherIndia = jobs.filter(j => 
  (j.experienceLevel === '2026_graduate' || j.experienceLevel === 'fresher_0_yoe' || (j.eligibility && (j.eligibility.accepts2026Grads || j.eligibility.acceptsFreshers))) &&
  ((j.allowedCountries && j.allowedCountries.includes('India')) || j.remoteEligibility === 'open_worldwide' || j.remoteEligibility === 'india_only' || (j.location && j.location.toLowerCase().includes('india')))
);
const tFilter1 = performance.now();
console.log('Fresher + India multi-predicate filter: ' + (tFilter1 - tFilter0).toFixed(2) + ' ms (' + fresherIndia.length + ' matches)');
