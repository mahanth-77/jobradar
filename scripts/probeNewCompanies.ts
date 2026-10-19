import fs from 'fs';

async function probeGreenhouse(token: string) {
  try {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 200) {
      const data: any = await res.json();
      return { token, ok: true, platform: 'greenhouse', count: data.jobs?.length || 0 };
    }
    return { token, ok: false, platform: 'greenhouse', status: res.status };
  } catch (err: any) {
    return { token, ok: false, platform: 'greenhouse', error: err.message };
  }
}

async function probeAshby(token: string) {
  try {
    const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${token}`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 200) {
      const data: any = await res.json();
      return { token, ok: true, platform: 'ashby', count: data.jobs?.length || 0 };
    }
    return { token, ok: false, platform: 'ashby', status: res.status };
  } catch (err: any) {
    return { token, ok: false, platform: 'ashby', error: err.message };
  }
}

async function run() {
  const ghCandidates = [
    'zapier', 'automattic', 'airtable', 'asana', 'hashicorp', 'pagerduty',
    'snyk', 'confluent', 'snowflake', 'nutanix', 'wiz', 'cloudflare',
    'freshworks', 'chargebee', 'druva', 'clevertap', 'browserstack',
    'sprinklr', 'dream11', 'zeta', 'juspay', 'mpl', 'curefit'
  ];

  const ashbyCandidates = [
    'airtable', 'snyk', 'linear', 'midjourney', 'cohere', 'retool',
    'glean', 'cursor', 'postman', 'hasura', 'tldraw', 'perplexity'
  ];

  const ghResults = await Promise.all(ghCandidates.map(probeGreenhouse));
  console.log('Valid Greenhouse:', ghResults.filter(r => r.ok && r.count > 0));

  const ashbyResults = await Promise.all(ashbyCandidates.map(probeAshby));
  console.log('Valid Ashby:', ashbyResults.filter(r => r.ok && r.count > 0));
}

run();
