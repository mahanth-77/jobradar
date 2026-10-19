async function inspect() {
  const pure = await (await fetch('https://boards-api.greenhouse.io/v1/boards/purestorage/jobs')).json();
  const rubrik = await (await fetch('https://boards-api.greenhouse.io/v1/boards/rubrik/jobs')).json();
  const zscaler = await (await fetch('https://boards-api.greenhouse.io/v1/boards/zscaler/jobs')).json();

  console.log('=== PURE STORAGE (370 jobs) ===');
  const pureIndia = pure.jobs.filter(j => j.location?.name?.toLowerCase().includes('india') || j.location?.name?.toLowerCase().includes('bangalore') || j.location?.name?.toLowerCase().includes('bengaluru'));
  console.log(`India jobs: ${pureIndia.length}`);
  pureIndia.slice(0, 10).forEach(j => console.log(` - ${j.title} | ${j.location?.name}`));

  console.log('\n=== RUBRIK (140 jobs) ===');
  const rubrikIndia = rubrik.jobs.filter(j => j.location?.name?.toLowerCase().includes('india') || j.location?.name?.toLowerCase().includes('bangalore') || j.location?.name?.toLowerCase().includes('bengaluru'));
  console.log(`India jobs: ${rubrikIndia.length}`);
  rubrikIndia.slice(0, 10).forEach(j => console.log(` - ${j.title} | ${j.location?.name}`));

  console.log('\n=== ZSCALER (365 jobs) ===');
  const zscalerIndia = zscaler.jobs.filter(j => j.location?.name?.toLowerCase().includes('india') || j.location?.name?.toLowerCase().includes('bangalore') || j.location?.name?.toLowerCase().includes('pune') || j.location?.name?.toLowerCase().includes('chandigarh'));
  console.log(`India jobs: ${zscalerIndia.length}`);
  zscalerIndia.slice(0, 10).forEach(j => console.log(` - ${j.title} | ${j.location?.name}`));
}

inspect();
