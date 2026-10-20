async function probeMore() {
  const list = [
    { name: 'Dream11 (lever)', url: 'https://api.lever.co/v0/postings/dreamsports?mode=json' },
    { name: 'Dream11 (dream11)', url: 'https://api.lever.co/v0/postings/dream11?mode=json' },
    { name: 'Slice (lever)', url: 'https://api.lever.co/v0/postings/slice?mode=json' },
    { name: 'Slice (sliceit)', url: 'https://api.lever.co/v0/postings/sliceit?mode=json' },
    { name: 'CoinDCX (lever)', url: 'https://api.lever.co/v0/postings/coindcx?mode=json' },
    { name: 'Jupiter (jupiter)', url: 'https://api.lever.co/v0/postings/jupiter?mode=json' },
    { name: 'Jupiter (jupiter-money)', url: 'https://api.lever.co/v0/postings/jupiter-money?mode=json' },
    { name: 'Navi (navi)', url: 'https://api.lever.co/v0/postings/navi?mode=json' },
    { name: 'Navi Technologies', url: 'https://api.lever.co/v0/postings/navitechnologies?mode=json' },
    { name: 'KreditBee', url: 'https://api.lever.co/v0/postings/kreditbee?mode=json' },
    { name: 'Cars24 (lever)', url: 'https://api.lever.co/v0/postings/cars24?mode=json' },
    { name: 'Licious (lever)', url: 'https://api.lever.co/v0/postings/licious?mode=json' },
    { name: 'CleverTap (lever)', url: 'https://api.lever.co/v0/postings/clevertap?mode=json' },
    { name: 'Unacademy (lever)', url: 'https://api.lever.co/v0/postings/unacademy?mode=json' },
    { name: 'Urban Company (ashby)', url: 'https://api.ashbyhq.com/posting-api/job-board/urbancompany' },
    { name: 'Urban Company (greenhouse)', url: 'https://boards-api.greenhouse.io/v1/boards/urbancompany/jobs' },
    { name: 'Zepto (ashby)', url: 'https://api.ashbyhq.com/posting-api/job-board/zeptonow' },
    { name: 'Zepto (lever)', url: 'https://api.lever.co/v0/postings/zepto?mode=json' },
    { name: 'Flipkart (smartrecruiters)', url: 'https://api.smartrecruiters.com/v1/companies/flipkart/postings' },
  ]

  for (const t of list) {
    try {
      const res = await fetch(t.url)
      if (res.ok) {
        const data: any = await res.json()
        const count = Array.isArray(data) ? data.length : (data.jobs ? data.jobs.length : (data.content ? data.content.length : 0))
        console.log(`✓ ${t.name}: HTTP ${res.status} -> ${count} jobs`)
      }
    } catch {}
  }
}

probeMore()
