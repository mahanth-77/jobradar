async function inspectBigThree() {
  console.log('=== DEEP INSPECTION: OPENAI, DATABRICKS, ANTHROPIC ===\n')

  // 1. OpenAI (Ashby)
  console.log('--- 1. OPENAI (ASHBY) ---')
  const openaiRes = await fetch('https://api.ashbyhq.com/posting-api/job-board/openai')
  const openaiData: any = await openaiRes.json()
  const openaiJobs = openaiData.jobs || []
  console.log(`OpenAI Total Raw Postings: ${openaiJobs.length}`)

  const openaiIds = new Set(openaiJobs.map((j: any) => j.id))
  console.log(`OpenAI Unique IDs: ${openaiIds.size}`)

  const openaiTitles = new Map<string, any[]>()
  for (const j of openaiJobs) {
    const t = j.title.trim()
    if (!openaiTitles.has(t)) openaiTitles.set(t, [])
    openaiTitles.get(t)!.push(j)
  }
  console.log(`OpenAI Unique Job Titles: ${openaiTitles.size}`)

  // Top titles with multiple location postings
  const multiLocOpenAI = Array.from(openaiTitles.entries())
    .filter(([_, list]) => list.length > 1)
    .sort((a, b) => b[1].length - a[1].length)
  console.log(`Titles published across multiple locations/variations: ${multiLocOpenAI.length}`)
  console.log('Sample multi-location OpenAI titles:')
  // Technical roles filter check
  const technicalOpenAI = openaiJobs.filter((j: any) => {
    const t = j.title.toLowerCase()
    const d = (j.department || j.team || '').toLowerCase()
    return (
      t.includes('engineer') ||
      t.includes('developer') ||
      t.includes('research') ||
      t.includes('scientist') ||
      t.includes('architect') ||
      t.includes('technical') ||
      t.includes('security') ||
      t.includes('systems') ||
      t.includes('infra') ||
      t.includes('platform') ||
      t.includes('data') ||
      t.includes('intern') ||
      t.includes('graduate') ||
      d.includes('engineering') ||
      d.includes('research')
    )
  })
  console.log(`OpenAI Engineering/Technical/Research Roles: ${technicalOpenAI.length}`)
  console.log(`OpenAI Non-Technical Roles (Sales, Legal, Recruiting, Finance): ${openaiJobs.length - technicalOpenAI.length}`)

  // 2. Databricks (Greenhouse)
  console.log('\n--- 2. DATABRICKS (GREENHOUSE) ---')
  const dbRes = await fetch('https://boards-api.greenhouse.io/v1/boards/databricks/jobs')
  const dbData: any = await dbRes.json()
  const dbJobs = dbData.jobs || []
  console.log(`Databricks Total Raw Postings: ${dbJobs.length}`)

  const dbIds = new Set(dbJobs.map((j: any) => String(j.id)))
  console.log(`Databricks Unique IDs: ${dbIds.size}`)

  const dbTitles = new Map<string, any[]>()
  for (const j of dbJobs) {
    const t = j.title.trim()
    if (!dbTitles.has(t)) dbTitles.set(t, [])
    dbTitles.get(t)!.push(j)
  }
  console.log(`Databricks Unique Job Titles: ${dbTitles.size}`)

  const multiLocDb = Array.from(dbTitles.entries())
    .filter(([_, list]) => list.length > 1)
    .sort((a, b) => b[1].length - a[1].length)
  console.log(`Titles published across multiple locations: ${multiLocDb.length}`)
  console.log('Sample multi-location Databricks titles:')
  for (const [title, list] of multiLocDb.slice(0, 5)) {
    const locs = list.map(j => j.location?.name || 'Unspecified').join(' | ')
    console.log(`  - "${title}" (${list.length} distinct Greenhouse IDs: ${locs})`)
  }

  // 3. Anthropic (Greenhouse)
  console.log('\n--- 3. ANTHROPIC (GREENHOUSE) ---')
  const anthRes = await fetch('https://boards-api.greenhouse.io/v1/boards/anthropic/jobs')
  const anthData: any = await anthRes.json()
  const anthJobs = anthData.jobs || []
  console.log(`Anthropic Total Raw Postings: ${anthJobs.length}`)

  const anthIds = new Set(anthJobs.map((j: any) => String(j.id)))
  console.log(`Anthropic Unique IDs: ${anthIds.size}`)

  const anthTitles = new Map<string, any[]>()
  for (const j of anthJobs) {
    const t = j.title.trim()
    if (!anthTitles.has(t)) anthTitles.set(t, [])
    anthTitles.get(t)!.push(j)
  }
  console.log(`Anthropic Unique Job Titles: ${anthTitles.size}`)

  const multiLocAnth = Array.from(anthTitles.entries())
    .filter(([_, list]) => list.length > 1)
    .sort((a, b) => b[1].length - a[1].length)
  console.log(`Titles published across multiple locations: ${multiLocAnth.length}`)
  console.log('Sample multi-location Anthropic titles:')
  for (const [title, list] of multiLocAnth.slice(0, 5)) {
    const locs = list.map(j => j.location?.name || 'Unspecified').join(' | ')
    console.log(`  - "${title}" (${list.length} distinct Greenhouse IDs: ${locs})`)
  }
}

inspectBigThree()
