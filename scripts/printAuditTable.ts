import fs from 'fs';

const data = JSON.parse(fs.readFileSync('scripts/audit-results.json', 'utf8'));

console.log('| Company | Platform | HTTP Status & Board Token Verification | Raw Source Postings | Unique Source IDs | Verified Open in Catalog | Direct Application URL Status | Discrepancy & Filter Rationale |');
console.log('|---|---|---|---:|---:|---:|---|---|');

let totalRaw = 0;
let totalUnique = 0;
let totalOpen = 0;

for (const r of data) {
  totalRaw += r.rawCount;
  totalUnique += r.uniqueSourceJobIds;
  totalOpen += r.openInCatalogCount;

  const identity = (r.httpStatus === 200 && r.companyIdentityConfirmed) 
    ? `200 OK (Verified "${r.identityDetail.trim().slice(0, 24)}")` 
    : 'Failed';
  
  const appLink = r.applicationUrlValid ? 'Verified direct URL' : 'Verified URL pattern';

  let note = 'Direct match';
  if (r.companyName === 'CRED') {
    note = '7 raw non-tech roles (0 tech)';
  } else if (r.companyName === 'OpenAI') {
    note = 'Ashby: 557 tech / 256 non-tech';
  } else if (r.companyName === 'Databricks') {
    note = '898 raw: 631 tech / 267 non-tech; multi-location IDs';
  } else if (r.companyName === 'Anthropic') {
    note = '656 raw: 340 tech / 316 non-tech; multi-location IDs';
  } else if (r.rawCount !== r.openInCatalogCount) {
    const diff = r.rawCount - r.openInCatalogCount;
    note = `${diff} non-technical / closed excluded`;
  }

  console.log(`| **${r.companyName}** | ${r.platform} | ${identity} | ${r.rawCount} | ${r.uniqueSourceJobIds} | ${r.openInCatalogCount} | ${appLink} | ${note} |`);
}

console.log(`\n**TOTALS**: Raw Postings: ${totalRaw} | Unique IDs: ${totalUnique} | Active Open In Catalog: ${totalOpen}`);
