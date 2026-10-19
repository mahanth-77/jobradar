import * as fs from 'fs';

const jobs = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'));

const internships = jobs.filter((j: any) => j.verificationStatus === 'Verified' && j.fresherCategory === 'eligible_internship');
console.log('Total verified internships currently:', internships.length);

const nonSweInternships: any[] = [];
const sweInternships: any[] = [];

for (const j of internships) {
  const t = (j.title || '').toLowerCase();
  const d = (j.description || '').toLowerCase();

  // Non-SWE patterns: procurement, sales, marketing, hr, recruiting, legal, tax, finance, mechanical, supply chain, content, graphic, business development
  const isNonSwe = /\b(?:procurement|sourcing|talent|recruiting|recruiter|human resources|hr|sales|marketing|growth|accounting|finance|legal|tax|content|graphic|copywriter|business development|supply chain|logistics|manufacturing|mechanical|civil|chemical)\b/i.test(t);

  if (isNonSwe) {
    nonSweInternships.push({ id: j.id, title: j.title, employer: j.employer, location: j.location });
  } else {
    sweInternships.push({ id: j.id, title: j.title, employer: j.employer, location: j.location });
  }
}

console.log('Non-SWE Internships found in category:', nonSweInternships.length);
console.log('Samples of non-SWE internships:');
console.log(nonSweInternships);
console.log('\nValid SWE Internships remaining:', sweInternships.length);
