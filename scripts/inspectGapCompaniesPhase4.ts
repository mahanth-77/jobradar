import * as fs from 'node:fs'
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry'

interface CanonicalCompany {
  id: string
  name: string
  careersUrl: string
  atsPlatform?: string
  atsEndpoint?: string
  scanningStatus: string
  integrationStatus: string
  isHiringInIndia?: boolean
  tier?: number
}

function rankGapCompanies() {
  const inventory: CanonicalCompany[] = JSON.parse(
    fs.readFileSync('src/data/canonicalCompanyInventory.json', 'utf8')
  )
  const automatedTokens = new Set(EMPLOYER_SOURCE_REGISTRY.map(s => s.boardToken.toLowerCase()))

  console.log(`Total canonical companies in inventory: ${inventory.length}`)
  console.log(`Automated sources in registry: ${EMPLOYER_SOURCE_REGISTRY.length}`)

  // Find companies not yet automated
  const gapCompanies = inventory.filter(c => !automatedTokens.has(c.name.toLowerCase()) && c.scanningStatus !== 'Automated scanning enabled')
  console.log(`Remaining non-automated companies: ${gapCompanies.length}`)

  // Identify high-value Indian tech and major global engineering centers in India
  // that use standard ATS platforms (Workday, Greenhouse, Lever, Ashby, SmartRecruiters)
  const candidateEmployers = [
    {
      name: 'PhonePe',
      platform: 'greenhouse',
      boardToken: 'phonepe',
      careersUrl: 'https://www.phonepe.com/careers/',
      category: 'Top Indian Fintech Unicorn (Bengaluru)',
      freshGradVolume: 'High (Major recruiter for SDE-1 / GET across Indian campuses)',
      apiReadiness: 'Official Greenhouse JSON board: https://boards-api.greenhouse.io/v1/boards/phonepe/jobs',
    },
    {
      name: 'Cred',
      platform: 'lever',
      boardToken: 'cred',
      careersUrl: 'https://cred.club/careers',
      category: 'Top Indian Consumer Fintech (Bengaluru)',
      freshGradVolume: 'High (Backend, iOS, Android, Full-Stack early career)',
      apiReadiness: 'Official Lever JSON API: https://api.lever.co/v0/postings/cred?mode=json',
    },
    {
      name: 'Urban Company',
      platform: 'greenhouse',
      boardToken: 'urbancompany',
      careersUrl: 'https://www.urbancompany.com/careers',
      category: 'Indian Home Services Unicorn (Gurugram)',
      freshGradVolume: 'High (Regular hiring for SDE 1 & Backend Java/Node)',
      apiReadiness: 'Official Greenhouse JSON board: https://boards-api.greenhouse.io/v1/boards/urbancompany/jobs',
    },
    {
      name: 'Groww',
      platform: 'lever',
      boardToken: 'groww',
      careersUrl: 'https://groww.in/careers',
      category: 'Top Indian Investment/Fintech Unicorn (Bengaluru)',
      freshGradVolume: 'High (Large-scale SDE 1, Frontend, Backend & QA hiring)',
      apiReadiness: 'Official Lever JSON API: https://api.lever.co/v0/postings/groww?mode=json',
    },
    {
      name: 'Postman',
      platform: 'greenhouse',
      boardToken: 'postman',
      careersUrl: 'https://www.postman.com/careers/',
      category: 'Developer Platform Unicorn (Bengaluru & Global)',
      freshGradVolume: 'High (Internships, Graduate Engineering, SWE I)',
      apiReadiness: 'Official Greenhouse JSON board: https://boards-api.greenhouse.io/v1/boards/postman/jobs',
    },
    {
      name: 'Swiggy',
      platform: 'greenhouse',
      boardToken: 'swiggy',
      careersUrl: 'https://careers.swiggy.com/',
      category: 'Indian Quick-Commerce & Food Tech Leader (Bengaluru)',
      freshGradVolume: 'High (Campus GET, Associate Software Engineer, SDE I)',
      apiReadiness: 'Official Greenhouse JSON board: https://boards-api.greenhouse.io/v1/boards/swiggy/jobs',
    },
    {
      name: 'Razorpay',
      platform: 'greenhouse',
      boardToken: 'razorpaysoftwaresolutions',
      careersUrl: 'https://razorpay.com/jobs/',
      category: 'Leading Payments Infrastructure Unicorn (Bengaluru)',
      freshGradVolume: 'High (SDE-1, Software Engineer Trainee)',
      apiReadiness: 'Official Greenhouse JSON board: https://boards-api.greenhouse.io/v1/boards/razorpaysoftwaresolutions/jobs',
    }
  ]

  console.log('\nTop Gap Employers Candidates for Verification:')
  console.table(candidateEmployers)
}

rankGapCompanies()
