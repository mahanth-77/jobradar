import fs from 'fs';

async function verifyFound() {
  const list = [
    { name: 'Snowflake', platform: 'ashby', slug: 'snowflake' },
    { name: 'Pure Storage', platform: 'greenhouse', slug: 'purestorage' },
    { name: 'Zscaler', platform: 'greenhouse', slug: 'zscaler' },
    { name: 'Porter', platform: 'greenhouse', slug: 'porter' },
    { name: 'Netradyne', platform: 'greenhouse', slug: 'netradyne' },
    { name: 'Sigmoid', platform: 'greenhouse', slug: 'sigmoid' },
    { name: 'Glance', platform: 'greenhouse', slug: 'glance' },
    { name: 'Rockstar Games', platform: 'greenhouse', slug: 'rockstargames' },
    { name: 'Epic Games', platform: 'greenhouse', slug: 'epicgames' },
    { name: 'Toyota Connected', platform: 'greenhouse', slug: 'toyotaconnected' },
    { name: 'Observe.AI', platform: 'greenhouse', slug: 'observeai' },
    { name: 'CloudSEK', platform: 'greenhouse', slug: 'cloudsek' },
  ];

  for (const item of list) {
    if (item.platform === 'greenhouse') {
      const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${item.slug}/jobs?content=false`);
      const data = await res.json();
      const sampleTitles = data.jobs.slice(0, 3).map((j: any) => j.title);
      console.log(`[VERIFIED GH] ${item.name} (${item.slug}): ${data.jobs.length} jobs. Samples:`, sampleTitles);
    } else if (item.platform === 'ashby') {
      const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${item.slug}`);
      const data = await res.json();
      const sampleTitles = data.jobs.slice(0, 3).map((j: any) => j.title);
      console.log(`[VERIFIED ASHBY] ${item.name} (${item.slug}): ${data.jobs.length} jobs. Samples:`, sampleTitles);
    }
  }
}

verifyFound().catch(console.error);
