const candidates = [
  { name: 'Cisco', slug: 'cisco', site: 'Cisco_Careers' },
  { name: 'Autodesk', slug: 'autodesk', site: 'ADSK_Ext' },
  { name: 'Autodesk (v2)', slug: 'autodesk', site: 'Autodesk_Careers' },
  { name: 'Dell', slug: 'dell', site: 'External' },
  { name: 'eBay', slug: 'ebay', site: 'apply' },
  { name: 'Intuit', slug: 'intuit', site: 'External' },
  { name: 'Palo Alto Networks', slug: 'paloaltonetworks', site: 'PANW' },
  { name: 'ServiceNow', slug: 'servicenow', site: 'ServiceNow_Careers' },
  { name: 'Walmart', slug: 'walmart', site: 'WalmartExternal' },
  { name: 'Western Digital', slug: 'westerndigital', site: 'WDC' },
  { name: 'Micron', slug: 'micron', site: 'External' },
  { name: 'Qualcomm (v2)', slug: 'qualcomm', site: 'External' },
  { name: 'Qualcomm (v3)', slug: 'qualcomm', site: 'Qualcomm_Careers' },
];

const hosts = ['wd1', 'wd2', 'wd3', 'wd5', 'wd12'];

async function main() {
  for (const c of candidates) {
    for (const host of hosts) {
      const url = `https://${c.slug}.${host}.myworkdayjobs.com/wday/cxs/${c.slug}/${c.site}/jobs`;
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
          console.log(`[FOUND!] ${c.name} on ${host}: ${json.total} jobs at ${url}`);
          break;
        }
      } catch (e) {}
    }
  }
}

main();
