import fs from 'fs';
import inventory from '../src/data/canonicalCompanyInventory.json';

interface WorkdayCompanyTest {
  canonicalName: string;
  originalUrl: string;
  tenant?: string;
  host?: string;
  site?: string;
  testedEndpoint?: string;
  status: number;
  totalJobs?: number;
  success: boolean;
  error?: string;
}

async function testWorkdayCompany(comp: any): Promise<WorkdayCompanyTest> {
  const url = comp.careersUrl || comp.officialCareersUrl || '';
  // match regex: https://<tenant>.<host>.myworkdayjobs.com/<lang>/<site> or without lang
  const m = url.match(/https?:\/\/([^.]+)\.(wd\d+)\.myworkdayjobs\.com(?:\/[a-zA-Z_-]+)?\/([^/?#]+)/i);

  if (!m) {
    return {
      canonicalName: comp.canonicalName,
      originalUrl: url,
      status: 0,
      success: false,
      error: 'Does not match standard Workday URL structure',
    };
  }

  const tenant = m[1];
  const host = m[2];
  let site = m[3];
  // clean site
  site = site.replace(/[/?#].*$/, '');

  const endpoint = `https://${tenant}.${host}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: '' }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const status = res.status;
    let totalJobs = 0;
    if (status === 200) {
      const data = await res.json() as any;
      totalJobs = data.total || (data.jobPostings ? data.jobPostings.length : 0);
    }

    return {
      canonicalName: comp.canonicalName,
      originalUrl: url,
      tenant,
      host,
      site,
      testedEndpoint: endpoint,
      status,
      totalJobs,
      success: status === 200,
    };
  } catch (err: any) {
    return {
      canonicalName: comp.canonicalName,
      originalUrl: url,
      tenant,
      host,
      site,
      testedEndpoint: endpoint,
      status: 0,
      success: false,
      error: err.message,
    };
  }
}

async function main() {
  const workdayComps = inventory.filter(c => {
    const url = (c.careersUrl || c.officialCareersUrl || '').toLowerCase();
    return url.includes('myworkdayjobs.com');
  });

  console.log(`Found ${workdayComps.length} Workday companies in directory.`);

  const results: WorkdayCompanyTest[] = [];
  for (const comp of workdayComps) {
    const res = await testWorkdayCompany(comp);
    results.push(res);
    if (res.success) {
      console.log(`✓ [SUCCESS] ${res.canonicalName}: ${res.totalJobs} jobs available (endpoint: ${res.testedEndpoint})`);
    } else {
      console.log(`✗ [FAILED] ${res.canonicalName}: HTTP ${res.status} (${res.error || 'bad endpoint'}) - URL: ${res.originalUrl}`);
    }
  }

  const successCount = results.filter(r => r.success).length;
  console.log(`\nWorkday Test Summary: ${successCount} of ${results.length} companies successfully accessible via public CXS API!`);

  fs.writeFileSync('scripts/workdayTestResults.json', JSON.stringify(results, null, 2), 'utf-8');
}

main();
