import fs from 'fs';
import type { JobListing } from '../src/types/job';

console.log('=== STARTING REMEDIATION & CATALOGUE OPTIMIZATION ===');

// 1. Load current catalogue
const catalogPath = 'public/data/latest-jobs.json';
const jobs: JobListing[] = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
console.log('Initial catalogue records:', jobs.length);

// 2. Filter out false-identity sources:
// - src-gh-porter (Porter Hospitality in Seattle)
// - src-gh-verse (Verse Inc energy storage in SF)
const filteredJobs = jobs.filter(j => j.sourceId !== 'src-gh-porter' && j.sourceId !== 'src-gh-verse');
console.log(`Removed ${jobs.length - filteredJobs.length} jobs from false-identity boards (porter & verse).`);
console.log('Remaining catalogue records:', filteredJobs.length);

// 3. Fix Databricks Manager false positives & Epic Games Internships
let databricksFixed = 0;
let epicFixed = 0;

for (const j of filteredJobs) {
  // Fix Databricks Manager roles
  if (
    j.id === 'src-gh-databricks-8614656002' ||
    j.id === 'src-gh-databricks-8176503002' ||
    (j.employer === 'Databricks' && j.title.toLowerCase().startsWith('manager,'))
  ) {
    j.experienceLevel = 'experienced_3_plus_yoe';
    j.experienceLabel = 'Senior / Leadership';
    j.eligibility.accepts2026Grads = false;
    j.eligibility.acceptsFreshers = false;
    j.eligibility.summary = 'Senior technical engineering management role. Excluded from entry-level/fresher candidates.';
    databricksFixed++;
  }

  // Fix Epic Games Internships
  if (
    j.employer === 'Epic Games' &&
    (j.title.toLowerCase().includes('intern') || j.employmentType === 'internship' || j.category === 'internship_graduate_program')
  ) {
    j.experienceLevel = '2026_graduate';
    j.experienceLabel = 'Internship (Student)';
    j.employmentType = 'graduate_program';
    j.eligibility.accepts2026Grads = true;
    j.eligibility.acceptsFreshers = true;
    j.eligibility.maxExperienceYearsRequired = 0;
    j.eligibility.summary = 'Student engineering internship program at Epic Games for university students.';
    j.eligibility.sourceQuote = 'Student internship opportunity.';
    epicFixed++;
  }

  // Optimize description size (cap at 400 chars)
  if (j.description && j.description.length > 400) {
    j.description = j.description.slice(0, 400).trim() + '...';
  }
}

console.log(`Corrected ${databricksFixed} Databricks manager false positives to experienced_3_plus_yoe.`);
console.log(`Corrected ${epicFixed} Epic Games internships to 2026_graduate / Internship.`);

// Save optimized catalogue
fs.writeFileSync(catalogPath, JSON.stringify(filteredJobs));
const stat = fs.statSync(catalogPath);
console.log(`Saved optimized catalogue to ${catalogPath}`);
console.log(`New catalogue size: ${(stat.size / (1024 * 1024)).toFixed(2)} MB`);
