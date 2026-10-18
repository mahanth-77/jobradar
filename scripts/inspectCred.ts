async function checkCred() {
  const res = await fetch('https://api.lever.co/v0/postings/cred?mode=json')
  const jobs = (await res.json()) as any[]
  console.log('CRED Postings:')
  for (const j of jobs) {
    console.log(`- ${j.text} | Team: ${j.categories?.team} | Dept: ${j.categories?.department}`)
  }
}
checkCred()
