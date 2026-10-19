async function checkSliceDetails() {
  const res = await fetch('https://boards-api.greenhouse.io/v1/boards/slice/jobs');
  const data = await res.json();
  console.log('Sample locations:', data.jobs.slice(0, 5).map((j: any) => ({ title: j.title, loc: j.location?.name })));
}
checkSliceDetails();
