async function testEndpoint(name: string, url: string) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ appliedFacets: {}, limit: 10, offset: 0, searchText: '' }),
    });
    const status = res.status;
    let total = 0;
    if (status === 200) {
      const json = await res.json() as any;
      total = json.total || 0;
    }
    console.log(`[${status === 200 ? 'SUCCESS' : 'FAILED'}] ${name}: HTTP ${status}, Total Jobs: ${total}`);
  } catch (err: any) {
    console.log(`[ERROR] ${name}: ${err.message}`);
  }
}

async function main() {
  await testEndpoint('Fractal Analytics', 'https://fractal.wd1.myworkdayjobs.com/wday/cxs/fractal/careers/jobs');
  await testEndpoint('Broadridge', 'https://broadridge.wd5.myworkdayjobs.com/wday/cxs/broadridge/careers/jobs');
  await testEndpoint('Intel (External)', 'https://intel.wd1.myworkdayjobs.com/wday/cxs/intel/External/jobs');
}

main();
