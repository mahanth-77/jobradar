import fs from 'fs';
import inventory from '../src/data/canonicalCompanyInventory.json';

interface CompanyAudit {
  canonicalName: string;
  careersUrl: string;
  atsProvider: string;
  detectedAts: string;
  detectedIdentifier?: string;
  hasPublicEndpoint: boolean;
  endpointUrl?: string;
  canReuseConnector: boolean;
  reusableConnectorType?: string;
  recommendedAction: string;
  technicalReason: string;
}

const auditList: CompanyAudit[] = [];

// ATS URL heuristics
for (const comp of inventory) {
  if (comp.integrationStatus !== 'CAREERS_LINK_ONLY') continue;

  const url = (comp.careersUrl || comp.officialCareersUrl || '').toLowerCase();
  let detectedAts = comp.atsProvider || 'custom_portal';
  let detectedIdentifier: string | undefined = comp.boardIdentifier;
  let hasPublicEndpoint = false;
  let endpointUrl: string | undefined = undefined;
  let canReuseConnector = false;
  let reusableConnectorType: string | undefined = undefined;
  let recommendedAction = 'Maintain verified manual careers portal link';
  let technicalReason = comp.missingReason || 'Proprietary career portal without public unauthenticated REST API.';

  // Check for Workday
  if (url.includes('myworkdayjobs.com')) {
    detectedAts = 'workday';
    // Extract tenant and site
    // e.g. https://target.wd5.myworkdayjobs.com/en-US/targetcareers
    const match = url.match(/https?:\/\/([^.]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:[a-zA-Z-]+)?\/?([^/?#]+)/i);
    if (match) {
      const tenant = match[1];
      const host = match[2];
      const site = match[3];
      detectedIdentifier = `${tenant}/${site}`;
      endpointUrl = `https://${tenant}.${host}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`;
      hasPublicEndpoint = true;
      recommendedAction = 'Candidate for Workday CXS client adapter';
      technicalReason = 'Standard Workday CXS public job search API reachable via POST request.';
    } else {
      technicalReason = 'Workday portal with non-standard tenant routing or localized redirect.';
    }
  } else if (url.includes('greenhouse.io') || url.includes('boards.greenhouse.io')) {
    detectedAts = 'greenhouse';
    canReuseConnector = true;
    reusableConnectorType = 'greenhouse';
    const match = url.match(/greenhouse\.io\/(?:embed\/job_board\/|jobs\/)?([^/?#]+)/i);
    if (match) {
      detectedIdentifier = match[1];
      endpointUrl = `https://boards-api.greenhouse.io/v1/boards/${match[1]}/jobs`;
      hasPublicEndpoint = true;
      recommendedAction = 'Integrate into existing Greenhouse connector';
      technicalReason = 'Public unauthenticated Greenhouse REST API supported.';
    }
  } else if (url.includes('lever.co')) {
    detectedAts = 'lever';
    canReuseConnector = true;
    reusableConnectorType = 'lever';
    const match = url.match(/jobs\.lever\.co\/([^/?#]+)/i);
    if (match) {
      detectedIdentifier = match[1];
      endpointUrl = `https://api.lever.co/v0/postings/${match[1]}?mode=json`;
      hasPublicEndpoint = true;
      recommendedAction = 'Integrate into existing Lever connector';
      technicalReason = 'Public unauthenticated Lever postings API supported.';
    }
  } else if (url.includes('ashbyhq.com')) {
    detectedAts = 'ashby';
    canReuseConnector = true;
    reusableConnectorType = 'ashby';
    const match = url.match(/jobs\.ashbyhq\.com\/([^/?#]+)/i);
    if (match) {
      detectedIdentifier = match[1];
      endpointUrl = `https://api.ashbyhq.com/posting-api/job-board/${match[1]}`;
      hasPublicEndpoint = true;
      recommendedAction = 'Integrate into existing Ashby connector';
      technicalReason = 'Public unauthenticated Ashby job-board API supported.';
    }
  } else if (url.includes('smartrecruiters.com')) {
    detectedAts = 'smartrecruiters';
    canReuseConnector = true;
    reusableConnectorType = 'smartrecruiters';
    const match = url.match(/smartrecruiters\.com\/([^/?#]+)/i);
    if (match) {
      detectedIdentifier = match[1];
      endpointUrl = `https://api.smartrecruiters.com/v1/companies/${match[1]}/postings`;
      hasPublicEndpoint = true;
      recommendedAction = 'Integrate into existing SmartRecruiters connector';
      technicalReason = 'Public unauthenticated SmartRecruiters postings API supported.';
    }
  } else if (url.includes('oraclecloud.com') || url.includes('taleo.net')) {
    detectedAts = 'oracle_cloud';
    technicalReason = 'Oracle Cloud / Taleo enterprise recruitment suite requiring authenticated candidate session and CSRF handshake.';
    recommendedAction = 'Retain verified careers portal link with direct search parameters';
  } else if (url.includes('successfactors.com') || url.includes('sap')) {
    detectedAts = 'sap_successfactors';
    technicalReason = 'SAP SuccessFactors portal requiring corporate OData authorization and session cookies.';
    recommendedAction = 'Retain verified careers portal link with direct search parameters';
  } else if (url.includes('icims.com')) {
    detectedAts = 'icims';
    technicalReason = 'iCIMS talent cloud portal with iframe encapsulation and bot protection.';
    recommendedAction = 'Retain verified careers portal link';
  }

  auditList.push({
    canonicalName: comp.canonicalName,
    careersUrl: comp.careersUrl || comp.officialCareersUrl,
    atsProvider: comp.atsProvider,
    detectedAts,
    detectedIdentifier,
    hasPublicEndpoint,
    endpointUrl,
    canReuseConnector,
    reusableConnectorType,
    recommendedAction,
    technicalReason,
  });
}

console.log(`Audited ${auditList.length} CAREERS_LINK_ONLY companies.`);
const atsCounts: Record<string, number> = {};
auditList.forEach(a => {
  atsCounts[a.detectedAts] = (atsCounts[a.detectedAts] || 0) + 1;
});
console.log('ATS Platform Distribution among 418 companies:', atsCounts);

const candidatesForAutomation = auditList.filter(a => a.hasPublicEndpoint || a.canReuseConnector);
console.log(`Found ${candidatesForAutomation.length} potential candidates for automation!`);
candidatesForAutomation.forEach(c => {
  console.log(`- ${c.canonicalName} (${c.detectedAts}): ${c.endpointUrl || c.careersUrl}`);
});

fs.writeFileSync('scripts/gapAuditResults.json', JSON.stringify(auditList, null, 2), 'utf-8');
