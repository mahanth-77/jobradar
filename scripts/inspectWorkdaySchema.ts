async function inspectWorkdaySchema() {
  const url = 'https://adobe.wd5.myworkdayjobs.com/wday/cxs/adobe/external_experienced/jobs';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept': 'application/json',
    },
    body: JSON.stringify({ appliedFacets: {}, limit: 5, offset: 0, searchText: '' }),
  });

  const json = await res.json() as any;
  console.log('Total jobs:', json.total);
  console.log('Job Postings sample:', JSON.stringify(json.jobPostings[0], null, 2));
}

inspectWorkdaySchema();
