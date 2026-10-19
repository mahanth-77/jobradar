async function checkSlice() {
  const res = await fetch('https://boards-api.greenhouse.io/v1/boards/slice/jobs');
  const data = await res.json();
  console.log('slice jobs count:', data.jobs.length);
  console.log('Sample slice job titles:', data.jobs.slice(0, 5).map((j: any) => j.title));
}
checkSlice();
