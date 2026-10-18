import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

// Test new grad / junior matching on the jobs that were previously experience_not_specified
let newGradCount = 0;
let juniorCount = 0;
let sampleNewGrads: string[] = [];
let sampleJuniors: string[] = [];

for (const j of jobs) {
  if (j.verificationStatus === 'Closed') continue;
  const t = j.title.toLowerCase();
  const c = (j.description || '').toLowerCase();

  const isGrad2026 = /(?:2026\s*(?:and\s*2025\s*)?graduate|graduating\s*in\s*2026|class\s*of\s*2026|2026\s*batch)/i.test(c) ||
    (t.includes('graduate') && t.includes('2026'));

  const isNewGrad = !isGrad2026 && (
    /(?:new\s*grad|university\s*grad|campus\s*grad|college\s*grad|graduate\s*software|graduate\s*engineer)/i.test(t) ||
    /(?:new\s*grad|university\s*grad|campus\s*grad|college\s*grad|graduate\s*software\s*engineer|university\s*graduate)/i.test(c)
  );

  const isJunior = !isGrad2026 && !isNewGrad && (
    /(?:junior|entry[\s-]level|associate\s+(?:software|developer|engineer|systems|qa|devops|data|platform|cloud|sre|technical\s+services))/i.test(t) ||
    /(?:entry[\s-]level\s+(?:software|developer|engineer)|junior\s+(?:software|developer|engineer))/i.test(c)
  );

  if (isNewGrad && j.experienceLevel === 'experience_not_specified') {
    newGradCount++;
    if (sampleNewGrads.length < 5) sampleNewGrads.push(`[${j.employer}] ${j.title}`);
  }
  if (isJunior && j.experienceLevel === 'experience_not_specified') {
    juniorCount++;
    if (sampleJuniors.length < 5) sampleJuniors.push(`[${j.employer}] ${j.title}`);
  }
}

console.log('Unspecified jobs now recognized as New Grad:', newGradCount);
sampleNewGrads.forEach(s => console.log(' + New Grad:', s));

console.log('\nUnspecified jobs now recognized as Entry-Level / Junior:', juniorCount);
sampleJuniors.forEach(s => console.log(' + Junior:', s));
