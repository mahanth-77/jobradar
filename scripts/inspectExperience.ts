import fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

// Check how experience is labeled currently
const labels = new Map<string, number>();
for (const j of jobs) {
  labels.set(j.experienceLabel, (labels.get(j.experienceLabel) || 0) + 1);
}

console.log('Current experience labels across all jobs:');
for (const [l, count] of labels.entries()) {
  console.log(` - "${l}": ${count}`);
}

// Let's inspect some titles where experience is currently 'experience_not_specified'
const unspecified = jobs.filter((j: any) => j.experienceLevel === 'experience_not_specified');
console.log('\nSample of experience_not_specified titles:');
unspecified.slice(0, 10).forEach((j: any) => {
  console.log(` - [${j.employer}] ${j.title}`);
});

// Check if any "Junior" or "Associate" or "Entry" or "Graduate" or "Intern" ended up in unspecified
const juniorInUnspecified = unspecified.filter((j: any) => {
  const t = j.title.toLowerCase();
  return t.includes('junior') || t.includes('associate') || t.includes('entry') || t.includes('grad') || t.includes('intern');
});
console.log('\nTitles with Junior/Associate/Entry/Grad/Intern in unspecified:', juniorInUnspecified.length);
juniorInUnspecified.forEach((j: any) => {
  console.log(` * [${j.employer}] ${j.title} (level: ${j.experienceLevel}, label: ${j.experienceLabel})`);
});
