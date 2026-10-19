import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';

console.log('Total sources in registry:', EMPLOYER_SOURCE_REGISTRY.length);
const byPlatform: Record<string, number> = {};
const byCategory: Record<string, number> = {};

for (const s of EMPLOYER_SOURCE_REGISTRY) {
  byPlatform[s.platform] = (byPlatform[s.platform] || 0) + 1;
  byCategory[s.category] = (byCategory[s.category] || 0) + 1;
}

console.log('By platform:', byPlatform);
console.log('By category:', byCategory);
console.log('\nAll registered companies:');
EMPLOYER_SOURCE_REGISTRY.forEach((s, idx) => {
  console.log(`${idx + 1}. ${s.companyName} (${s.platform} - ${s.boardToken}) [${s.category}]`);
});
