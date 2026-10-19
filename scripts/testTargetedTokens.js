async function testTokens() {
  const tests = [
    { name: 'Pocket FM Lever', url: 'https://api.lever.co/v0/postings/pocketfm?mode=json' },
    { name: 'Pocket FM GH', url: 'https://boards-api.greenhouse.io/v1/boards/pocketfm/jobs' },
    { name: 'CRED GH', url: 'https://boards-api.greenhouse.io/v1/boards/cred/jobs' },
    { name: 'CRED Ashby', url: 'https://api.ashbyhq.com/posting-api/job-board/cred' },
    { name: 'CRED Lever', url: 'https://api.lever.co/v0/postings/cred?mode=json' },
    { name: 'Groww GH', url: 'https://boards-api.greenhouse.io/v1/boards/groww/jobs' },
    { name: 'Groww Lever', url: 'https://api.lever.co/v0/postings/groww?mode=json' },
    { name: 'Groww Ashby', url: 'https://api.ashbyhq.com/posting-api/job-board/groww' },
    { name: 'Urban Company GH', url: 'https://boards-api.greenhouse.io/v1/boards/urbancompany/jobs' },
    { name: 'Urban Company Lever', url: 'https://api.lever.co/v0/postings/urbancompany?mode=json' },
    { name: 'Urban Company Ashby', url: 'https://api.ashbyhq.com/posting-api/job-board/urbancompany' },
    { name: 'Delhivery GH', url: 'https://boards-api.greenhouse.io/v1/boards/delhivery/jobs' },
    { name: 'Shadowfax GH', url: 'https://boards-api.greenhouse.io/v1/boards/shadowfax/jobs' },
    { name: 'Shadowfax Lever', url: 'https://api.lever.co/v0/postings/shadowfax?mode=json' },
    { name: 'Shiprocket Lever', url: 'https://api.lever.co/v0/postings/shiprocket?mode=json' },
    { name: 'Shiprocket GH', url: 'https://boards-api.greenhouse.io/v1/boards/shiprocket/jobs' },
    { name: 'CoinSwitch GH', url: 'https://boards-api.greenhouse.io/v1/boards/coinswitch/jobs' },
    { name: 'CoinSwitch Lever', url: 'https://api.lever.co/v0/postings/coinswitch?mode=json' },
    { name: 'CoinDCX Lever', url: 'https://api.lever.co/v0/postings/coindcx?mode=json' },
    { name: 'CoinDCX GH', url: 'https://boards-api.greenhouse.io/v1/boards/coindcx/jobs' },
    { name: 'Darwinbox GH', url: 'https://boards-api.greenhouse.io/v1/boards/darwinbox/jobs' },
    { name: 'Darwinbox Lever', url: 'https://api.lever.co/v0/postings/darwinbox?mode=json' },
    { name: 'Hasura GH', url: 'https://boards-api.greenhouse.io/v1/boards/hasura/jobs' },
    { name: 'Hasura Lever', url: 'https://api.lever.co/v0/postings/hasura?mode=json' },
    { name: 'Whatfix GH', url: 'https://boards-api.greenhouse.io/v1/boards/whatfix/jobs' },
    { name: 'Whatfix Lever', url: 'https://api.lever.co/v0/postings/whatfix?mode=json' },
    { name: 'Chargebee GH', url: 'https://boards-api.greenhouse.io/v1/boards/chargebee/jobs' },
    { name: 'Chargebee Lever', url: 'https://api.lever.co/v0/postings/chargebee?mode=json' },
    { name: 'MoEngage Lever', url: 'https://api.lever.co/v0/postings/moengage?mode=json' },
    { name: 'MoEngage GH', url: 'https://boards-api.greenhouse.io/v1/boards/moengage/jobs' },
    { name: 'LeadSquared GH', url: 'https://boards-api.greenhouse.io/v1/boards/leadsquared/jobs' },
    { name: 'LeadSquared Lever', url: 'https://api.lever.co/v0/postings/leadsquared?mode=json' },
    { name: 'Pixxel Lever', url: 'https://api.lever.co/v0/postings/pixxel?mode=json' },
    { name: 'Pixxel GH', url: 'https://boards-api.greenhouse.io/v1/boards/pixxel/jobs' },
    { name: 'Pixxel Ashby', url: 'https://api.ashbyhq.com/posting-api/job-board/pixxel' },
    { name: 'Skyroot Lever', url: 'https://api.lever.co/v0/postings/skyroot?mode=json' },
    { name: 'Skyroot GH', url: 'https://boards-api.greenhouse.io/v1/boards/skyroot/jobs' },
    { name: 'Agnikul Lever', url: 'https://api.lever.co/v0/postings/agnikul?mode=json' },
    { name: 'Agnikul GH', url: 'https://boards-api.greenhouse.io/v1/boards/agnikul/jobs' },
    { name: 'Krutrim GH', url: 'https://boards-api.greenhouse.io/v1/boards/krutrim/jobs' },
    { name: 'Krutrim Ashby', url: 'https://api.ashbyhq.com/posting-api/job-board/krutrim' },
    { name: 'Qure.ai GH', url: 'https://boards-api.greenhouse.io/v1/boards/qureai/jobs' },
    { name: 'Qure.ai Lever', url: 'https://api.lever.co/v0/postings/qureai?mode=json' },
    { name: 'Decentro GH', url: 'https://boards-api.greenhouse.io/v1/boards/decentro/jobs' },
    { name: 'Decentro Lever', url: 'https://api.lever.co/v0/postings/decentro?mode=json' },
    { name: 'KreditBee Lever', url: 'https://api.lever.co/v0/postings/kreditbee?mode=json' },
    { name: 'Moneyview Lever', url: 'https://api.lever.co/v0/postings/moneyview?mode=json' },
    { name: 'Lendingkart Lever', url: 'https://api.lever.co/v0/postings/lendingkart?mode=json' },
    { name: 'Fibe Lever', url: 'https://api.lever.co/v0/postings/fibe?mode=json' },
  ];

  for (const t of tests) {
    try {
      const res = await fetch(t.url, { signal: AbortSignal.timeout(3000) });
      if (res.status === 200) {
        const d = await res.json();
        const count = Array.isArray(d) ? d.length : (d.jobs ? d.jobs.length : 0);
        if (count > 0) {
          console.log(`[ACTIVE] ${t.name}: ${count} jobs -> ${t.url}`);
        }
      }
    } catch (e) {}
  }
}

testTokens();
