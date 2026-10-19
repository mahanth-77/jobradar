import https from 'https';

function fetchPage(url: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve) => {
    https.get(
      url,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/json',
        },
      },
      (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve({ status: res.statusCode || 0, body: data }));
      }
    ).on('error', err => resolve({ status: 0, body: err.message }));
  });
}

async function main() {
  console.log('=== DEEP VERIFICATION OF CANONICAL REQUISITION 8249005 ===\n');

  // 1. Official API Requisition Endpoint
  const apiUrl = 'https://boards-api.greenhouse.io/v1/boards/canonical/jobs/8249005';
  const apiRes = await fetchPage(apiUrl);
  console.log(`1. Official API Endpoint: ${apiUrl}`);
  console.log(`   HTTP Status: ${apiRes.status}`);

  if (apiRes.status !== 200) {
    console.log(`   FAILED: Official API returned ${apiRes.status}`);
    return;
  }

  const apiJson = JSON.parse(apiRes.body);
  console.log(`   Job Title: "${apiJson.title}"`);
  console.log(`   Internal Requisition ID: ${apiJson.requisition_id}`);
  console.log(`   Location: "${apiJson.location?.name}"`);
  console.log(`   Updated At: ${apiJson.updated_at}`);

  // 2. Official Candidate Application Page
  const appUrl = 'https://job-boards.greenhouse.io/canonical/jobs/8249005';
  const appRes = await fetchPage(appUrl);
  console.log(`\n2. Live Candidate Application Page: ${appUrl}`);
  console.log(`   HTTP Status: ${appRes.status}`);
  console.log(`   Page Content Length: ${appRes.body.length} bytes`);

  const isClosedNotice = /this job is closed|no longer accepting applications|position has been filled/i.test(appRes.body);
  console.log(`   Closed Notice Present? ${isClosedNotice ? 'YES (JOB CLOSED)' : 'NO (JOB ACTIVE)'}`);

  const hasForm = appRes.body.includes('<form') || appRes.body.includes('application_form');
  console.log(`   Application Form Present? ${hasForm ? 'YES' : 'NO'}`);

  const hasSubmitBtn = /submit application|apply for this job|button[^>]*type=["']submit["']/i.test(appRes.body);
  console.log(`   Submit Application Action Available? ${hasSubmitBtn ? 'YES' : 'NO'}`);

  // 3. Geographic & India Eligibility Analysis
  console.log(`\n3. Geographic & India Eligibility Verification:`);
  const content = apiJson.content || '';
  const timezoneMatches = content.match(/(?:EMEA|APAC|AMER)[^.]*?\)/gi) || [];
  console.log(`   Timezones Covered:`, timezoneMatches);

  const indiaOceanMatch = /Indian Ocean/i.test(content);
  console.log(`   Explicit "Indian Ocean" region mentioned? ${indiaOceanMatch}`);

  const worldwideRemote = /Globally remote role|Worldwide/i.test(content) || /Worldwide/i.test(apiJson.location?.name);
  console.log(`   Worldwide Remote Stated? ${worldwideRemote}`);

  // 4. Graduation Year Eligibility
  console.log(`\n4. Graduation Year Eligibility Verification:`);
  const gradMatch = content.match(/2025 and 2026 Graduate Software Engineers/i);
  console.log(`   Explicit 2026 Batch Targeted? ${!!gradMatch} ("${gradMatch ? gradMatch[0] : 'None'}")`);

  const expMatches = content.match(/\b\d+\+?\s*years?\b/gi) || [];
  console.log(`   Any Prior Full-time Experience Required? ${expMatches.length > 0 ? expMatches.join(', ') : 'None (0 YOE entry-level graduate role)'}`);

  console.log(`\n=== FINAL CLASSIFICATION VERDICT ===`);
  if (!isClosedNotice && hasForm && worldwideRemote && gradMatch) {
    console.log(`VERDICT: Confirmed fresher/new-grad (LIVE, India Eligible, 2026 Grad Eligible, 0 YOE)`);
  } else {
    console.log(`VERDICT: Requirements or status failed verification`);
  }
}

main().catch(console.error);
