interface TestReq {
  name: string;
  tenant: string;
  host: string;
  site: string;
}

const list: TestReq[] = [
  { name: 'Salesforce', tenant: 'salesforce', host: 'wd12', site: 'External_Career_Site' },
  { name: 'Salesforce (v2)', tenant: 'salesforce', host: 'wd1', site: 'External_Career_Site' },
  { name: 'Walmart', tenant: 'walmart', host: 'wd5', site: 'WalmartExternal' },
  { name: 'Cisco', tenant: 'cisco', host: 'wd1', site: 'Cisco_Careers' },
  { name: 'Autodesk', tenant: 'autodesk', host: 'wd1', site: 'ADSK_Ext' },
  { name: 'Intuit', tenant: 'intuit', host: 'wd1', site: 'External' },
  { name: 'eBay', tenant: 'ebay', host: 'wd1', site: 'apply' },
  { name: 'Dell', tenant: 'dell', host: 'wd1', site: 'External' },
  { name: 'HP', tenant: 'hp', host: 'wd5', site: 'ExternalCareerSite' },
  { name: 'ServiceNow', tenant: 'servicenow', host: 'wd1', site: 'ServiceNow_Careers' },
  { name: 'VMware', tenant: 'vmware', host: 'wd1', site: 'VMware' },
  { name: 'Palo Alto Networks', tenant: 'paloaltonetworks', host: 'wd1', site: 'External' },
];

async function main() {
  for (const item of list) {
    const url = `https://${item.tenant}.${item.host}.myworkdayjobs.com/wday/cxs/${item.tenant}/${item.site}/jobs`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ appliedFacets: {}, limit: 5, offset: 0, searchText: '' }),
      });
      if (res.status === 200) {
        const json = await res.json() as any;
        console.log(`[FOUND!] ${item.name}: ${json.total} jobs at ${url}`);
      } else {
        // console.log(`[404/Fail] ${item.name}: ${res.status}`);
      }
    } catch (e: any) {
      // console.log(`[Err] ${item.name}`);
    }
  }
}

main();
