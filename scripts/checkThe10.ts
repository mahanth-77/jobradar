async function checkThe10() {
  const sources = [
    { name: 'Snowflake', platform: 'ashby', token: 'snowflake' },
    { name: 'Pure Storage', platform: 'greenhouse', token: 'purestorage' },
    { name: 'Zscaler', platform: 'greenhouse', token: 'zscaler' },
    { name: 'Netradyne', platform: 'greenhouse', token: 'netradyne' },
    { name: 'Sigmoid', platform: 'greenhouse', token: 'sigmoid' },
    { name: 'Rockstar Games', platform: 'greenhouse', token: 'rockstargames' },
    { name: 'Epic Games', platform: 'greenhouse', token: 'epicgames' },
    { name: 'Observe.AI', platform: 'greenhouse', token: 'observeai' },
    { name: 'CloudSEK', platform: 'greenhouse', token: 'cloudsek' },
    { name: 'Pocket FM', platform: 'lever', token: 'pocketfm' },
  ];

  for (const s of sources) {
    let url = '';
    if (s.platform === 'greenhouse') url = `https://boards-api.greenhouse.io/v1/boards/${s.token}/jobs`;
    if (s.platform === 'lever') url = `https://api.lever.co/v0/postings/${s.token}?mode=json`;
    if (s.platform === 'ashby') url = `https://api.ashbyhq.com/posting-api/job-board/${s.token}`;

    const res = await fetch(url);
    const data = await res.json();
    let jobs = s.platform === 'lever' ? data : data.jobs;
    const techJobs = jobs.filter((j: any) => {
      const t = (j.title || j.text || '').toLowerCase();
      return t.includes('engineer') || t.includes('developer') || t.includes('software');
    });
    console.log(`[VERIFIED] ${s.name}: ${jobs.length} total jobs, ${techJobs.length} tech jobs. Sample tech: "${techJobs[0]?.title || techJobs[0]?.text || 'none'}"`);
  }
}

checkThe10();
