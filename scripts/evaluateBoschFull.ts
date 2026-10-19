import { evaluateCandidateEligibility } from '../src/services/verification/eligibilityClassifier';
import { isSoftwareEngineeringRole } from '../src/services/verification/roleClassifier';

async function main() {
  let offset = 0;
  const limit = 100;
  let allJobs: any[] = [];

  while (true) {
    const url = `https://api.smartrecruiters.com/v1/companies/boschgroup/postings?country=in&limit=${limit}&offset=${offset}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'JobRadar/1.0' } });
    if (!res.ok) break;
    const data = await res.json();
    const content = data.content || [];
    allJobs = allJobs.concat(content);
    if (content.length < limit || allJobs.length >= data.totalFound) break;
    offset += limit;
  }

  console.log(`Fetched ${allJobs.length} total Bosch India jobs.`);

  let techCount = 0;
  let nonTechCount = 0;
  const techJobs: any[] = [];

  for (const j of allJobs) {
    const roleRes = isSoftwareEngineeringRole(j.name, j.department?.label || '', '');
    if (roleRes.isSoftwareEngineering) {
      techCount++;
      const evalRes = evaluateCandidateEligibility(j.name, '');
      techJobs.push({
        id: j.id,
        name: j.name,
        location: j.location?.city,
        category: evalRes.fresherCategory,
        label: evalRes.label,
      });
    } else {
      nonTechCount++;
    }
  }

  console.log(`Technical software engineering jobs: ${techCount}`);
  console.log(`Non-technical (mechanical/logistic/sales): ${nonTechCount}`);

  const byCat: Record<string, number> = {};
  for (const t of techJobs) {
    byCat[t.category] = (byCat[t.category] || 0) + 1;
  }
  console.log('Technical jobs by FresherCategory:', byCat);
  console.log('Sample entry/fresher/unspecified:', techJobs.filter(t => t.category !== 'not_fresher_eligible').slice(0, 15));
}

main().catch(console.error);
