async function checkPorter() {
  const res = await fetch('https://boards-api.greenhouse.io/v1/boards/porter/jobs');
  const data = await res.json();
  console.log('Porter jobs count:', data.jobs.length);
  console.log('Porter sample jobs:', data.jobs.map((j: any) => ({ title: j.title, loc: j.location?.name })));
}
checkPorter();
