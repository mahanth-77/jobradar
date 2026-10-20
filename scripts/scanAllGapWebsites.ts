import fs from 'fs';
import inventory from '../src/data/canonicalCompanyInventory.json';

interface DeepProbeResult {
  canonicalName: string;
  url: string;
  finalUrl?: string;
  status: number;
  detectedPlatform: string;
  identifier?: string;
  notes: string;
}

async function probeCompany(comp: any): Promise<DeepProbeResult> {
  const url = comp.careersUrl || comp.officialCareersUrl || '';
  if (!url) {
    return {
      canonicalName: comp.canonicalName,
      url: '',
      status: 0,
      detectedPlatform: 'none',
      notes: 'No URL configured',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timer);

    const finalUrl = res.url.toLowerCase();
    const status = res.status;
    let detectedPlatform = 'custom_portal';
    let identifier: string | undefined = undefined;
    let notes = '';

    // Check final URL
    if (finalUrl.includes('myworkdayjobs.com')) {
      detectedPlatform = 'workday';
      const m = finalUrl.match(/https?:\/\/([^.]+)\.(wd\d+)\.myworkdayjobs\.com(?:\/[a-zA-Z_-]+)?\/([^/?#]+)/i);
      if (m) {
        identifier = `${m[1]}:${m[2]}:${m[3].replace(/[/?#].*$/, '')}`;
      }
      notes = 'Redirected to Workday ATS';
    } else if (finalUrl.includes('greenhouse.io') || finalUrl.includes('boards.greenhouse.io')) {
      detectedPlatform = 'greenhouse';
      const m = finalUrl.match(/greenhouse\.io\/(?:embed\/job_board\/|jobs\/)?([^/?#]+)/i);
      if (m) identifier = m[1];
      notes = 'Redirected to Greenhouse ATS';
    } else if (finalUrl.includes('lever.co')) {
      detectedPlatform = 'lever';
      const m = finalUrl.match(/jobs\.lever\.co\/([^/?#]+)/i);
      if (m) identifier = m[1];
      notes = 'Redirected to Lever ATS';
    } else if (finalUrl.includes('ashbyhq.com')) {
      detectedPlatform = 'ashby';
      const m = finalUrl.match(/jobs\.ashbyhq\.com\/([^/?#]+)/i);
      if (m) identifier = m[1];
      notes = 'Redirected to Ashby ATS';
    } else if (finalUrl.includes('smartrecruiters.com')) {
      detectedPlatform = 'smartrecruiters';
      const m = finalUrl.match(/smartrecruiters\.com\/([^/?#]+)/i);
      if (m) identifier = m[1];
      notes = 'Redirected to SmartRecruiters ATS';
    } else if (finalUrl.includes('oraclecloud.com') || finalUrl.includes('taleo.net')) {
      detectedPlatform = 'oracle_cloud';
      notes = 'Oracle Cloud / Taleo enterprise portal';
    } else if (finalUrl.includes('successfactors') || finalUrl.includes('sap')) {
      detectedPlatform = 'sap_successfactors';
      notes = 'SAP SuccessFactors portal';
    } else if (finalUrl.includes('icims.com')) {
      detectedPlatform = 'icims';
      notes = 'iCIMS talent cloud';
    } else {
      // Check HTML content for embedded ATS scripts/iframes
      try {
        const html = (await res.text()).slice(0, 50000).toLowerCase();
        if (html.includes('greenhouse.io')) {
          const ghMatch = html.match(/boards\.greenhouse\.io\/embed\/job_board\?for=([a-zA-Z0-9_-]+)/i) ||
                          html.match(/api\.greenhouse\.io\/v1\/boards\/([a-zA-Z0-9_-]+)/i);
          if (ghMatch) {
            detectedPlatform = 'greenhouse';
            identifier = ghMatch[1];
            notes = 'Embedded Greenhouse board found in HTML';
          }
        } else if (html.includes('lever.co')) {
          const leverMatch = html.match(/jobs\.lever\.co\/([a-zA-Z0-9_-]+)/i);
          if (leverMatch) {
            detectedPlatform = 'lever';
            identifier = leverMatch[1];
            notes = 'Embedded Lever postings found in HTML';
          }
        } else if (html.includes('ashbyhq.com')) {
          const ashbyMatch = html.match(/jobs\.ashbyhq\.com\/([a-zA-Z0-9_-]+)/i);
          if (ashbyMatch) {
            detectedPlatform = 'ashby';
            identifier = ashbyMatch[1];
            notes = 'Embedded Ashby job board found in HTML';
          }
        }
      } catch (e) {}
    }

    return {
      canonicalName: comp.canonicalName,
      url,
      finalUrl,
      status,
      detectedPlatform,
      identifier,
      notes,
    };
  } catch (err: any) {
    return {
      canonicalName: comp.canonicalName,
      url,
      status: 0,
      detectedPlatform: comp.atsProvider || 'custom_portal',
      notes: `Fetch failed: ${err.message}`,
    };
  }
}

async function main() {
  const gapCompanies = inventory.filter(c => c.integrationStatus === 'CAREERS_LINK_ONLY');
  console.log(`Probing all ${gapCompanies.length} gap companies in batches of 15...`);

  const results: DeepProbeResult[] = [];
  const BATCH_SIZE = 15;
  for (let i = 0; i < gapCompanies.length; i += BATCH_SIZE) {
    const batch = gapCompanies.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(batch.map(c => probeCompany(c)));
    results.push(...batchResults);
    console.log(`Processed ${results.length}/${gapCompanies.length} companies...`);
  }

  const platformSummary: Record<string, number> = {};
  results.forEach(r => {
    platformSummary[r.detectedPlatform] = (platformSummary[r.detectedPlatform] || 0) + 1;
  });
  console.log('\nDeep Probe Platform Summary:', platformSummary);

  const automatedCandidates = results.filter(r => ['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workday'].includes(r.detectedPlatform) && r.identifier);
  console.log(`Found ${automatedCandidates.length} candidate endpoints with identifiers!`);
  automatedCandidates.forEach(c => {
    console.log(`- ${c.canonicalName}: ${c.detectedPlatform} (${c.identifier}) -> ${c.notes}`);
  });

  fs.writeFileSync('scripts/deepProbeResults.json', JSON.stringify(results, null, 2), 'utf-8');
}

main();
