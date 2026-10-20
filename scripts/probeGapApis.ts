async function probeCandidates() {
  const candidates = [
    { name: 'PhonePe', url: 'https://boards-api.greenhouse.io/v1/boards/phonepe/jobs' },
    { name: 'Cred', url: 'https://api.lever.co/v0/postings/cred?mode=json' },
    { name: 'Groww', url: 'https://api.lever.co/v0/postings/groww?mode=json' },
    { name: 'Postman', url: 'https://boards-api.greenhouse.io/v1/boards/postman/jobs' },
    { name: 'Urban Company', url: 'https://boards-api.greenhouse.io/v1/boards/urbancompany/jobs' },
    { name: 'Swiggy', url: 'https://boards-api.greenhouse.io/v1/boards/swiggy/jobs' },
    { name: 'Razorpay', url: 'https://boards-api.greenhouse.io/v1/boards/razorpaysoftwaresolutions/jobs' },
    { name: 'Zepto', url: 'https://boards-api.greenhouse.io/v1/boards/zepto/jobs' },
    { name: 'Juspay', url: 'https://boards-api.greenhouse.io/v1/boards/juspay/jobs' },
    { name: 'BrowserStack', url: 'https://boards-api.greenhouse.io/v1/boards/browserstack/jobs' }
  ]

  console.log('Testing live public ATS API endpoints for candidate gap employers...')

  for (const c of candidates) {
    try {
      const res = await fetch(c.url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } })
      console.log(`- ${c.name} (${c.url}): HTTP ${res.status}`)
      if (res.ok) {
        const data: any = await res.json()
        const count = Array.isArray(data) ? data.length : (data.jobs ? data.jobs.length : 0)
        console.log(`  -> SUCCESS! Live jobs count: ${count}`)
      }
    } catch (err: any) {
      console.log(`- ${c.name}: ERROR ${err.message}`)
    }
  }
}

probeCandidates()
