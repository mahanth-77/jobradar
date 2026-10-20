async function detectSiteName(name: string, url: string) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml',
      },
    });
    const html = await res.text();
    // Look for client-uri or wday/cxs pattern or site name in config JSON
    const cxsMatch = html.match(/\/wday\/cxs\/[^/]+\/([^/"']+)/i);
    const uriMatch = html.match(/"uri":"\/([^"]+)"/i);
    const siteMatch = html.match(/"siteName":"([^"]+)"/i);
    const pathMatch = html.match(/currentPath":"\/([^"]+)"/i);
    console.log(`${name}: cxsMatch=${cxsMatch ? cxsMatch[1] : 'none'}, siteMatch=${siteMatch ? siteMatch[1] : 'none'}, uriMatch=${uriMatch ? uriMatch[1] : 'none'}`);
  } catch (err: any) {
    console.log(`${name} fetch error: ${err.message}`);
  }
}

async function main() {
  await detectSiteName('Qualcomm', 'https://qualcomm.wd5.myworkdayjobs.com/External');
  await detectSiteName('F5', 'https://f5.wd5.myworkdayjobs.com/f5jobs');
  await detectSiteName('Synopsys', 'https://synopsys.wd1.myworkdayjobs.com/SynopsysExternalCareersSite');
  await detectSiteName('Applied Materials', 'https://appliedmaterials.wd1.myworkdayjobs.com/Applied_Materials_Careers');
}

main();
