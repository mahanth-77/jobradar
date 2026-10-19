async function testGlobalTech() {
  const tests = [
    { name: 'Pure Storage GH', url: 'https://boards-api.greenhouse.io/v1/boards/purestorage/jobs' },
    { name: 'Pure Storage Lever', url: 'https://api.lever.co/v0/postings/purestorage?mode=json' },
    { name: 'Rubrik GH', url: 'https://boards-api.greenhouse.io/v1/boards/rubrik/jobs' },
    { name: 'Cohesity GH', url: 'https://boards-api.greenhouse.io/v1/boards/cohesity/jobs' },
    { name: 'Cohesity Lever', url: 'https://api.lever.co/v0/postings/cohesity?mode=json' },
    { name: 'Palo Alto Networks GH', url: 'https://boards-api.greenhouse.io/v1/boards/paloaltonetworks/jobs' },
    { name: 'Fortinet GH', url: 'https://boards-api.greenhouse.io/v1/boards/fortinet/jobs' },
    { name: 'CrowdStrike GH', url: 'https://boards-api.greenhouse.io/v1/boards/crowdstrike/jobs' },
    { name: 'Zscaler GH', url: 'https://boards-api.greenhouse.io/v1/boards/zscaler/jobs' },
    { name: 'F5 GH', url: 'https://boards-api.greenhouse.io/v1/boards/f5/jobs' },
    { name: 'Autodesk GH', url: 'https://boards-api.greenhouse.io/v1/boards/autodesk/jobs' },
    { name: 'Arm GH', url: 'https://boards-api.greenhouse.io/v1/boards/arm/jobs' },
    { name: 'Arm Lever', url: 'https://api.lever.co/v0/postings/arm?mode=json' },
    { name: 'Akamai GH', url: 'https://boards-api.greenhouse.io/v1/boards/akamai/jobs' },
    { name: 'Akamai Lever', url: 'https://api.lever.co/v0/postings/akamai?mode=json' },
    { name: 'Couchbase GH', url: 'https://boards-api.greenhouse.io/v1/boards/couchbase/jobs' },
    { name: 'Miro GH', url: 'https://boards-api.greenhouse.io/v1/boards/miro/jobs' },
    { name: 'Docker GH', url: 'https://boards-api.greenhouse.io/v1/boards/docker/jobs' },
    { name: 'Reddit GH', url: 'https://boards-api.greenhouse.io/v1/boards/reddit/jobs' },
    { name: 'Pinterest GH', url: 'https://boards-api.greenhouse.io/v1/boards/pinterest/jobs' },
    { name: 'Notion GH', url: 'https://boards-api.greenhouse.io/v1/boards/notion/jobs' },
    { name: 'Airtable GH', url: 'https://boards-api.greenhouse.io/v1/boards/airtable/jobs' },
    { name: 'Webflow GH', url: 'https://boards-api.greenhouse.io/v1/boards/webflow/jobs' },
    { name: 'Sentry GH', url: 'https://boards-api.greenhouse.io/v1/boards/sentry/jobs' },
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
    } catch {}
  }
}

testGlobalTech();
