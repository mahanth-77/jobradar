import fs from 'fs';

async function checkZeta() {
  const res = await fetch('https://api.lever.co/v0/postings/zeta?mode=json');
  const data = await res.json();
  console.log('=== ZETA (Lever) ===');
  console.log('Count:', data.length);
  data.slice(0, 5).forEach(j => console.log(`- ${j.text} | Loc: ${j.categories?.location} | Team: ${j.categories?.team}`));
}

async function checkSarvam() {
  const res = await fetch('https://api.ashbyhq.com/posting-api/job-board/sarvam');
  const data = await res.json();
  console.log('=== SARVAM AI (Ashby) ===');
  console.log('Count:', data.jobs.length);
  data.jobs.slice(0, 8).forEach(j => console.log(`- ${j.title} | Loc: ${j.location}`));
}

async function checkNavi() {
  const res = await fetch('https://api.ashbyhq.com/posting-api/job-board/navi');
  const data = await res.json();
  console.log('=== NAVI (Ashby) ===');
  console.log('Count:', data.jobs.length);
  data.jobs.slice(0, 5).forEach(j => console.log(`- ${j.title} | Loc: ${j.location}`));
}

async function checkPine() {
  const res = await fetch('https://boards-api.greenhouse.io/v1/boards/pine/jobs');
  const data = await res.json();
  console.log('=== PINE (Greenhouse) ===');
  console.log('Count:', data.jobs.length);
  data.jobs.slice(0, 5).forEach(j => console.log(`- ${j.title} | Loc: ${j.location?.name}`));
}

async function checkSlice() {
  const res = await fetch('https://boards-api.greenhouse.io/v1/boards/slice/jobs');
  const data = await res.json();
  console.log('=== SLICE (Greenhouse) ===');
  console.log('Count:', data.jobs.length);
  data.jobs.slice(0, 5).forEach(j => console.log(`- ${j.title} | Loc: ${j.location?.name}`));
}

async function checkSafe() {
  const res = await fetch('https://api.lever.co/v0/postings/safe?mode=json');
  const data = await res.json();
  console.log('=== SAFE (Lever) ===');
  console.log('Count:', data.length);
  data.slice(0, 5).forEach(j => console.log(`- ${j.text} | Loc: ${j.categories?.location}`));
}

async function main() {
  await checkZeta();
  await checkSarvam();
  await checkNavi();
  await checkPine();
  await checkSlice();
  await checkSafe();
}

main();
