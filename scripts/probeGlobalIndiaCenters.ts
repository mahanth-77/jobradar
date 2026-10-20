async function probeGlobalIndiaCenters() {
  const tests = [
    { name: 'Elastic', url: 'https://boards-api.greenhouse.io/v1/boards/elastic/jobs' },
    { name: 'GitLab', url: 'https://boards-api.greenhouse.io/v1/boards/gitlab/jobs' },
    { name: 'HashiCorp', url: 'https://boards-api.greenhouse.io/v1/boards/hashicorp/jobs' },
    { name: 'Twilio', url: 'https://boards-api.greenhouse.io/v1/boards/twilio/jobs' },
    { name: 'Databricks', url: 'https://boards-api.greenhouse.io/v1/boards/databricks/jobs' },
    { name: 'Atlassian', url: 'https://api.lever.co/v0/postings/atlassian?mode=json' },
    { name: 'Palo Alto Networks', url: 'https://api.smartrecruiters.com/v1/companies/PaloAltoNetworks/postings' }
  ]

  for (const t of tests) {
    try {
      const res = await fetch(t.url)
      if (res.ok) {
        const data: any = await res.json()
        const count = Array.isArray(data) ? data.length : (data.jobs ? data.jobs.length : (data.content ? data.content.length : 0))
        console.log(`✓ ${t.name}: HTTP ${res.status} -> ${count} jobs`)
      }
    } catch {}
  }
}

probeGlobalIndiaCenters()
