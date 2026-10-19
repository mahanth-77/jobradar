import fs from 'fs';

async function verifyCompany(name: string, platform: 'greenhouse' | 'ashby', token: string) {
  if (platform === 'greenhouse') {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${token}`);
    const data: any = await res.json();
    console.log(`[Greenhouse] ${name} (${token}): name="${data.name}", description="${data.content?.slice(0, 40)}"`);
  } else {
    const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${token}`);
    const data: any = await res.json();
    const sampleJob = data.jobs?.[0];
    console.log(`[Ashby] ${name} (${token}): count=${data.jobs?.length}, sampleJobUrl="${sampleJob?.jobUrl || sampleJob?.applyUrl}"`);
  }
}

async function run() {
  await verifyCompany('Druva', 'greenhouse', 'druva');
  await verifyCompany('Thoughtworks', 'greenhouse', 'thoughtworks');
  await verifyCompany('Grafana Labs', 'greenhouse', 'grafanalabs');
  await verifyCompany('Affirm', 'greenhouse', 'affirm');
  await verifyCompany('Asana', 'greenhouse', 'asana');
  await verifyCompany('PagerDuty', 'greenhouse', 'pagerduty');
  await verifyCompany('Scale AI', 'greenhouse', 'scaleai');
  await verifyCompany('Notion', 'ashby', 'notion');
  await verifyCompany('ElevenLabs', 'ashby', 'elevenlabs');
  await verifyCompany('Snyk', 'ashby', 'snyk');
}

run();
