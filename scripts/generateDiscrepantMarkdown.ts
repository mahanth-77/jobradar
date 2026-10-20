import * as fs from 'node:fs'

interface DiscrepantRecord {
  index: number
  jobId: string
  employer: string
  title: string
  verificationStatus: string
  experienceLevel: string
  fresherCategory: string
  maxRequiredExperience: string | number
  internshipStatus: string
  reason: string
}

const records: DiscrepantRecord[] = JSON.parse(fs.readFileSync('scripts/discrepantRecordsAudit.json', 'utf8'))

let md = '| # | Job ID | Employer | Job Title | Verification Status | Experience Level | Fresher Category | Max Exp (YOE) | Internship Status | Classification & Reason |\n'
md += '| :-: | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |\n'

records.forEach(r => {
  md += `| ${r.index} | \`${r.jobId}\` | **${r.employer}** | ${r.title.replace(/\|/g, '-')} | \`${r.verificationStatus}\` | \`${r.experienceLevel}\` | \`${r.fresherCategory}\` | \`${r.maxRequiredExperience}\` | ${r.internshipStatus} | ${r.reason} |\n`
})

fs.writeFileSync('scripts/discrepant_table.md', md)
console.log(`Generated table with ${records.length} records to scripts/discrepant_table.md`)
