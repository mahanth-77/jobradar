async function probeAlternativeTokens() {
  const tests = [
    // Greenhouse boards
    { name: 'Freshworks', url: 'https://boards-api.greenhouse.io/v1/boards/freshworks/jobs' },
    { name: 'Postman (alternative)', url: 'https://boards-api.greenhouse.io/v1/boards/postmanenterprises/jobs' },
    { name: 'Postman (careers)', url: 'https://boards-api.greenhouse.io/v1/boards/getpostman/jobs' },
    { name: 'Razorpay (razorpay)', url: 'https://boards-api.greenhouse.io/v1/boards/razorpay/jobs' },
    { name: 'Swiggy (swiggy1)', url: 'https://boards-api.greenhouse.io/v1/boards/swiggy1/jobs' },
    { name: 'Swiggy (careers)', url: 'https://boards-api.greenhouse.io/v1/boards/bundltechnologies/jobs' },
    { name: 'Zepto (zeptonow)', url: 'https://boards-api.greenhouse.io/v1/boards/zeptonow/jobs' },
    { name: 'Blinkit', url: 'https://boards-api.greenhouse.io/v1/boards/blinkit/jobs' },
    { name: 'Zomato', url: 'https://boards-api.greenhouse.io/v1/boards/zomato/jobs' },
    { name: 'Ola', url: 'https://boards-api.greenhouse.io/v1/boards/olacabs/jobs' },
    { name: 'Khatabook', url: 'https://boards-api.greenhouse.io/v1/boards/khatabook/jobs' },
    { name: 'Dream11', url: 'https://boards-api.greenhouse.io/v1/boards/dreamsports/jobs' },
    { name: 'Cars24', url: 'https://boards-api.greenhouse.io/v1/boards/cars24/jobs' },
    { name: 'PhysicsWallah', url: 'https://boards-api.greenhouse.io/v1/boards/physicswallah/jobs' },
    { name: 'Unacademy', url: 'https://boards-api.greenhouse.io/v1/boards/unacademy/jobs' },
    { name: 'MPL', url: 'https://boards-api.greenhouse.io/v1/boards/mpl/jobs' },
    // Lever boards
    { name: 'Paytm', url: 'https://api.lever.co/v0/postings/paytm?mode=json' },
    { name: 'One97', url: 'https://api.lever.co/v0/postings/one97?mode=json' },
    { name: 'Postman (lever)', url: 'https://api.lever.co/v0/postings/postman?mode=json' },
    { name: 'BrowserStack (lever)', url: 'https://api.lever.co/v0/postings/browserstack?mode=json' },
    { name: 'Urban Company (lever)', url: 'https://api.lever.co/v0/postings/urbancompany?mode=json' },
    { name: 'Licious', url: 'https://api.lever.co/v0/postings/licious?mode=json' },
    { name: 'CleverTap', url: 'https://api.lever.co/v0/postings/clevertap?mode=json' },
    // Ashby boards
    { name: 'Zepto (ashby)', url: 'https://api.ashbyhq.com/posting-api/job-board/zepto' },
    { name: 'Swiggy (ashby)', url: 'https://api.ashbyhq.com/posting-api/job-board/swiggy' },
    { name: 'BrowserStack (ashby)', url: 'https://api.ashbyhq.com/posting-api/job-board/browserstack' },
    { name: 'Postman (ashby)', url: 'https://api.ashbyhq.com/posting-api/job-board/postman' },
    // SmartRecruiters
    { name: 'Publicis Sapient', url: 'https://api.smartrecruiters.com/v1/companies/PublicisSapient/postings' },
    { name: 'Thoughtworks', url: 'https://boards-api.greenhouse.io/v1/boards/thoughtworks/jobs' },
  ]

  console.log('Testing alternative tokens...')
  for (const t of tests) {
    try {
      const res = await fetch(t.url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
      if (res.ok) {
        const data: any = await res.json()
        const count = Array.isArray(data) ? data.length : (data.jobs ? data.jobs.length : (data.content ? data.content.length : 0))
        console.log(`✓ ${t.name} (${t.url}): HTTP ${res.status} -> ${count} jobs`)
      } else {
        // console.log(`✗ ${t.name}: HTTP ${res.status}`)
      }
    } catch (e: any) {
      // console.log(`! ${t.name}: ${e.message}`)
    }
  }
}

probeAlternativeTokens()
