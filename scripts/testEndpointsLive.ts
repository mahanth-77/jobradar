// Use Node.js native global fetch

async function testCandidate(name: string, type: string, url: string, isPost = false) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    
    let res;
    if (isPost) {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: '' }),
        signal: controller.signal,
      });
    } else {
      res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
        },
        signal: controller.signal,
      });
    }
    clearTimeout(timer);

    const status = res.status;
    let jobCount = 0;
    if (status === 200) {
      const data = await res.json() as any;
      if (Array.isArray(data)) {
        jobCount = data.length;
      } else if (data.jobs && Array.isArray(data.jobs)) {
        jobCount = data.jobs.length;
      } else if (data.jobPostings && Array.isArray(data.jobPostings)) {
        jobCount = data.total || data.jobPostings.length;
      }
    }
    console.log(`[${status === 200 ? 'SUCCESS' : 'FAILED '}] ${name} (${type}) -> HTTP ${status}, Jobs detected: ${jobCount}`);
    return { name, type, url, status, jobCount, success: status === 200 };
  } catch (err: any) {
    console.log(`[ERROR  ] ${name} (${type}) -> ${err.message}`);
    return { name, type, url, status: 0, error: err.message, success: false };
  }
}

async function main() {
  console.log('Testing Candidate Greenhouse / Lever / Ashby / SmartRecruiters:');
  await testCandidate('Zepto', 'greenhouse', 'https://boards-api.greenhouse.io/v1/boards/zepto/jobs');
  await testCandidate('Postman', 'greenhouse', 'https://boards-api.greenhouse.io/v1/boards/postman/jobs');
  await testCandidate('BrowserStack', 'greenhouse', 'https://boards-api.greenhouse.io/v1/boards/browserstack/jobs');
  await testCandidate('CleverTap', 'lever', 'https://api.lever.co/v0/postings/clevertap?mode=json');
  await testCandidate('Razorpay', 'greenhouse', 'https://boards-api.greenhouse.io/v1/boards/razorpay/jobs');
  await testCandidate('Unity', 'greenhouse', 'https://boards-api.greenhouse.io/v1/boards/unity/jobs');

  console.log('\nTesting Workday CXS endpoints:');
  await testCandidate('NVIDIA', 'workday', 'https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs', true);
  await testCandidate('Adobe', 'workday', 'https://adobe.wd5.myworkdayjobs.com/wday/cxs/adobe/external_experienced/jobs', true);
  await testCandidate('Qualcomm', 'workday', 'https://qualcomm.wd5.myworkdayjobs.com/wday/cxs/qualcomm/External/jobs', true);
  await testCandidate('PayPal', 'workday', 'https://paypal.wd1.myworkdayjobs.com/wday/cxs/paypal/jobs/jobs', true);
  await testCandidate('Target', 'workday', 'https://target.wd5.myworkdayjobs.com/wday/cxs/target/targetcareers/jobs', true);
  await testCandidate('CrowdStrike', 'workday', 'https://crowdstrike.wd5.myworkdayjobs.com/wday/cxs/crowdstrike/crowdstrikecareers/jobs', true);
}

main();
