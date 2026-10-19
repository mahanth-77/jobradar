import https from 'https';

interface TargetRole {
  name: string;
  url: string;
  directUrl: string;
  boardType: 'greenhouse' | 'lever';
}

function fetchJson(url: string): Promise<{ status: number; body: any }> {
  return new Promise((resolve) => {
    https.get(url, { headers: { 'User-Agent': 'JobRadar-Auditor/1.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode || 0, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode || 0, body: data });
        }
      });
    }).on('error', (err) => resolve({ status: 0, body: err.message }));
  });
}

function cleanHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function run() {
  const checkTime = new Date().toISOString();
  console.log(`\n=== AUDITING PRIORITY ROLES AT ${checkTime} ===\n`);

  const roles: TargetRole[] = [
    {
      name: 'Canonical Graduate Software Engineer, Open Source and Linux',
      url: 'https://boards-api.greenhouse.io/v1/boards/canonical/jobs/8249005',
      directUrl: 'https://job-boards.greenhouse.io/canonical/jobs/8249005#app',
      boardType: 'greenhouse',
    },
    {
      name: 'Canonical Graduate Software Engineer - Cloud Solutions',
      url: 'https://boards-api.greenhouse.io/v1/boards/canonical/jobs/8249010',
      directUrl: 'https://job-boards.greenhouse.io/canonical/jobs/8249010#app',
      boardType: 'greenhouse',
    },
    {
      name: 'Zscaler Software Engineer - Java Backend',
      url: 'https://boards-api.greenhouse.io/v1/boards/zscaler/jobs/5261571007',
      directUrl: 'https://job-boards.greenhouse.io/zscaler/jobs/5261571007#app',
      boardType: 'greenhouse',
    },
    {
      name: 'Safe Security Software Development Engineer I (SDE-I)',
      url: 'https://api.lever.co/v0/postings/safe/6c2f5678-38a5-40ac-a0d7-f5274a1fd620',
      directUrl: 'https://jobs.lever.co/safe/6c2f5678-38a5-40ac-a0d7-f5274a1fd620',
      boardType: 'lever',
    },
    {
      name: 'Stripe Software Engineering Intern (Summer 2026)',
      url: 'https://boards-api.greenhouse.io/v1/boards/stripe/jobs/8031833',
      directUrl: 'https://job-boards.greenhouse.io/stripe/jobs/8031833#app',
      boardType: 'greenhouse',
    },
  ];

  for (const r of roles) {
    const res = await fetchJson(r.url);
    console.log(`------------------------------------------------------------`);
    console.log(`Target: ${r.name}`);
    console.log(`API URL: ${r.url}`);
    console.log(`Direct Candidate URL: ${r.directUrl}`);
    console.log(`HTTP Status: ${res.status}`);

    if (res.status !== 200) {
      console.log(`STATUS: INACTIVE / DELISTED (HTTP ${res.status})`);
      continue;
    }

    const data = res.body;
    let title = '';
    let reqId = '';
    let location = '';
    let rawContent = '';

    if (r.boardType === 'greenhouse') {
      title = data.title;
      reqId = String(data.requisition_id || data.id);
      location = data.location?.name || 'Unspecified';
      rawContent = data.content || '';
    } else if (r.boardType === 'lever') {
      title = data.text;
      reqId = data.id;
      location = data.categories?.location || 'Unspecified';
      rawContent = (data.descriptionPlain || '') + '\n' + (data.additionalPlain || '');
      if (!rawContent.trim() && data.description) {
        rawContent = data.description + '\n' + (data.additional || '');
      }
    }

    const text = cleanHtml(rawContent);

    console.log(`Official Requisition Title: "${title}"`);
    console.log(`Requisition ID: ${reqId}`);
    console.log(`Location: ${location}`);
    console.log(`Content Length: ${text.length} chars`);

    // Extract specifics
    console.log(`\nRequirements Extraction:`);

    // Degree matches
    const degreeMatches = text.match(/(?:bachelor|master|b\.?tech|b\.?e\.?|degree|computer science|stem)[^.]{0,100}/gi) || [];
    console.log(`- Degree Requirements: ${degreeMatches.slice(0, 3).join(' | ') || 'None explicitly listed'}`);

    // Experience matches
    const expMatches = text.match(/(?:[0-9]+\+?\s*(?:-\s*[0-9]+)?\s*years?(?:\s*of)?\s*experience|minimum\s*[0-9]+\s*years?|no\s*experience|recent\s*graduate|fresher)[^.]{0,80}/gi) || [];
    console.log(`- Experience Requirements: ${expMatches.slice(0, 4).join(' | ') || 'No explicit years stated'}`);

    // Graduation year matches
    const gradMatches = text.match(/(?:202[0-9]|graduat(?:e|ing|ion)|class\s*of\s*202[0-9]|enrolled|university)[^.]{0,80}/gi) || [];
    console.log(`- Graduation / University: ${gradMatches.slice(0, 4).join(' | ') || 'None explicitly listed'}`);

    // Remote / India eligibility
    const indiaMatches = text.match(/(?:india|bengaluru|bangalore|hyderabad|delhi|gurgaon|remote|worldwide|home\s*based)[^.]{0,60}/gi) || [];
    console.log(`- Geographic / Remote: ${indiaMatches.slice(0, 4).join(' | ') || 'None found'}`);

    // Java / Backend matches
    const techMatches = text.match(/(?:java|spring|backend|distributed|python|go|sql|microservices)[^.]{0,60}/gi) || [];
    console.log(`- Tech Stack: ${techMatches.slice(0, 4).join(' | ') || 'None found'}`);
    console.log(`\n`);
  }
}

run().catch(console.error);
