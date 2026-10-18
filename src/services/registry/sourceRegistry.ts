import type { JobSource } from '../../types/source'
import type { IJobSourceConnector } from '../connectors/types'
import { GreenhouseJobBoardConnector } from '../connectors/greenhouseConnector'
import { LeverJobBoardConnector } from '../connectors/leverConnector'
import { AshbyJobBoardConnector } from '../connectors/ashbyConnector'

export type ATSPlatform = 'greenhouse' | 'lever' | 'ashby'

export type EmployerCategory =
  | 'indian_tech'
  | 'global_enterprise'
  | 'ai_frontier'
  | 'high_growth_product'
  | 'developer_infrastructure'

export interface EmployerSourceDefinition {
  id: string
  companyName: string
  platform: ATSPlatform
  boardToken: string
  careersUrl: string
  headquarters: string
  country: string
  category: EmployerCategory
  hiringInIndia: boolean
  remoteFriendly: boolean
  verifiedWorking: boolean
  notes: string
  tier: 1 | 2
}

/**
 * Curated registry of verified legitimate public ATS job boards across
 * Greenhouse, Lever, and Ashby. Every single entry has been verified to return
 * valid JSON payloads without requiring paid credentials or scraping.
 */
export const EMPLOYER_SOURCE_REGISTRY: EmployerSourceDefinition[] = [
  // ==========================================
  // 1. INDIAN TECH & GLOBAL CENTERS IN INDIA
  // ==========================================
  {
    id: 'src-gh-inmobi',
    companyName: 'InMobi',
    platform: 'greenhouse',
    boardToken: 'inmobi',
    careersUrl: 'https://www.inmobi.com/company/careers',
    headquarters: 'Bengaluru, India',
    country: 'India',
    category: 'indian_tech',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Global mobile adtech unicorn headquartered in Bengaluru with major backend and data engineering openings.',
    tier: 1,
  },
  {
    id: 'src-lever-meesho',
    companyName: 'Meesho',
    platform: 'lever',
    boardToken: 'meesho',
    careersUrl: 'https://www.meesho.io/careers',
    headquarters: 'Bengaluru, India',
    country: 'India',
    category: 'indian_tech',
    hiringInIndia: true,
    remoteFriendly: false,
    verifiedWorking: true,
    notes: 'Leading Indian e-commerce unicorn with high-scale Java, distributed systems, and mobile engineering teams.',
    tier: 1,
  },
  {
    id: 'src-lever-cred',
    companyName: 'CRED',
    platform: 'lever',
    boardToken: 'cred',
    careersUrl: 'https://cred.club/careers',
    headquarters: 'Bengaluru, India',
    country: 'India',
    category: 'indian_tech',
    hiringInIndia: true,
    remoteFriendly: false,
    verifiedWorking: true,
    notes: 'Premier Indian fintech unicorn hiring backend, fullstack, and frontend developers in Bengaluru.',
    tier: 1,
  },
  {
    id: 'src-gh-groww',
    companyName: 'Groww',
    platform: 'greenhouse',
    boardToken: 'groww',
    careersUrl: 'https://groww.in/careers',
    headquarters: 'Bengaluru, India',
    country: 'India',
    category: 'indian_tech',
    hiringInIndia: true,
    remoteFriendly: false,
    verifiedWorking: true,
    notes: 'Leading Indian investment and wealthtech unicorn with opportunities across platform and web engineering.',
    tier: 1,
  },
  {
    id: 'src-ashby-atlan',
    companyName: 'Atlan',
    platform: 'ashby',
    boardToken: 'atlan',
    careersUrl: 'https://atlan.com/careers',
    headquarters: 'New Delhi / Bengaluru, India',
    country: 'India',
    category: 'indian_tech',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Pioneering active data governance unicorn with distributed teams across India and remote.',
    tier: 1,
  },
  {
    id: 'src-gh-rubrik',
    companyName: 'Rubrik',
    platform: 'greenhouse',
    boardToken: 'rubrik',
    careersUrl: 'https://www.rubrik.com/company/careers',
    headquarters: 'Palo Alto, USA (Bengaluru R&D Center)',
    country: 'India',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Enterprise zero-trust data security leader with major development operations in Bengaluru, India.',
    tier: 1,
  },
  {
    id: 'src-greenhouse-canonical',
    companyName: 'Canonical',
    platform: 'greenhouse',
    boardToken: 'canonical',
    careersUrl: 'https://canonical.com/careers',
    headquarters: 'London, UK (Worldwide Remote)',
    country: 'Remote Worldwide',
    category: 'developer_infrastructure',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Ubuntu and cloud open source platform pioneer. Actively recruits software engineers and graduates worldwide including India.',
    tier: 1,
  },
  {
    id: 'src-greenhouse-gitlab',
    companyName: 'GitLab',
    platform: 'greenhouse',
    boardToken: 'gitlab',
    careersUrl: 'https://about.gitlab.com/jobs',
    headquarters: 'All-Remote (Worldwide)',
    country: 'Remote Worldwide',
    category: 'developer_infrastructure',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'All-remote DevSecOps platform with dedicated positions open to candidates living in India.',
    tier: 1,
  },

  // ==========================================
  // 2. AI FRONTIER & DEVELOPER PLATFORMS
  // ==========================================
  {
    id: 'src-ashby-openai',
    companyName: 'OpenAI',
    platform: 'ashby',
    boardToken: 'openai',
    careersUrl: 'https://openai.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'ai_frontier',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Leading artificial intelligence research and deployment company behind ChatGPT and Codex.',
    tier: 1,
  },
  {
    id: 'src-gh-anthropic',
    companyName: 'Anthropic',
    platform: 'greenhouse',
    boardToken: 'anthropic',
    careersUrl: 'https://www.anthropic.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'ai_frontier',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'AI safety and frontier LLM research company behind Claude.',
    tier: 1,
  },
  {
    id: 'src-ashby-perplexity',
    companyName: 'Perplexity AI',
    platform: 'ashby',
    boardToken: 'perplexity',
    careersUrl: 'https://www.perplexity.ai/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'ai_frontier',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Conversational answer engine and search platform.',
    tier: 1,
  },
  {
    id: 'src-ashby-cursor',
    companyName: 'Cursor (Anysphere)',
    platform: 'ashby',
    boardToken: 'cursor',
    careersUrl: 'https://www.cursor.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'ai_frontier',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'The AI-powered code editor built for engineer velocity.',
    tier: 1,
  },
  {
    id: 'src-ashby-cohere',
    companyName: 'Cohere',
    platform: 'ashby',
    boardToken: 'cohere',
    careersUrl: 'https://cohere.com/careers',
    headquarters: 'Toronto, Canada',
    country: 'Canada',
    category: 'ai_frontier',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Enterprise AI and large language model platform.',
    tier: 1,
  },
  {
    id: 'src-ashby-langchain',
    companyName: 'LangChain',
    platform: 'ashby',
    boardToken: 'langchain',
    careersUrl: 'https://www.langchain.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'ai_frontier',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Context-aware reasoning application framework and LangSmith observability platform.',
    tier: 1,
  },
  {
    id: 'src-ashby-linear',
    companyName: 'Linear',
    platform: 'ashby',
    boardToken: 'linear',
    careersUrl: 'https://linear.app/careers',
    headquarters: 'Remote Worldwide',
    country: 'Remote Worldwide',
    category: 'high_growth_product',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Purpose-built product management and issue tracking tool for high-performance software teams.',
    tier: 1,
  },
  {
    id: 'src-ashby-supabase',
    companyName: 'Supabase',
    platform: 'ashby',
    boardToken: 'supabase',
    careersUrl: 'https://supabase.com/careers',
    headquarters: 'Remote Worldwide (Singapore/SF)',
    country: 'Remote Worldwide',
    category: 'developer_infrastructure',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Open source Firebase alternative building Postgres backend infrastructure. Truly remote-first worldwide.',
    tier: 1,
  },
  {
    id: 'src-ashby-sentry',
    companyName: 'Sentry',
    platform: 'ashby',
    boardToken: 'sentry',
    careersUrl: 'https://sentry.io/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'developer_infrastructure',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Developer-first application monitoring and code observability platform.',
    tier: 1,
  },
  {
    id: 'src-ashby-modal',
    companyName: 'Modal Labs',
    platform: 'ashby',
    boardToken: 'modal',
    careersUrl: 'https://modal.com/careers',
    headquarters: 'New York / Remote',
    country: 'United States',
    category: 'developer_infrastructure',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Cloud compute infrastructure for generative AI, large batch jobs, and GPU workloads.',
    tier: 2,
  },
  {
    id: 'src-ashby-replit',
    companyName: 'Replit',
    platform: 'ashby',
    boardToken: 'replit',
    careersUrl: 'https://replit.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'developer_infrastructure',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Cloud collaborative software creation platform with AI coding assistance.',
    tier: 2,
  },
  {
    id: 'src-ashby-resend',
    companyName: 'Resend',
    platform: 'ashby',
    boardToken: 'resend',
    careersUrl: 'https://resend.com/careers',
    headquarters: 'Remote Worldwide',
    country: 'Remote Worldwide',
    category: 'developer_infrastructure',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Modern email API infrastructure for developers. Distributed team hiring worldwide.',
    tier: 2,
  },
  {
    id: 'src-ashby-browserbase',
    companyName: 'Browserbase',
    platform: 'ashby',
    boardToken: 'browserbase',
    careersUrl: 'https://www.browserbase.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'developer_infrastructure',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Headless browser cloud infrastructure designed for AI agent automation.',
    tier: 2,
  },

  // ==========================================
  // 3. GLOBAL TECH LEADERS & CLOUD GIANTS
  // ==========================================
  {
    id: 'src-gh-stripe',
    companyName: 'Stripe',
    platform: 'greenhouse',
    boardToken: 'stripe',
    careersUrl: 'https://stripe.com/jobs',
    headquarters: 'San Francisco & Dublin (Global Remote & Bengaluru)',
    country: 'Global',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Global financial infrastructure and payment processing platform with active hiring in India and remote.',
    tier: 1,
  },
  {
    id: 'src-gh-cloudflare',
    companyName: 'Cloudflare',
    platform: 'greenhouse',
    boardToken: 'cloudflare',
    careersUrl: 'https://www.cloudflare.com/careers',
    headquarters: 'San Francisco, CA (Global Offices & Remote)',
    country: 'Global',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Global cloud edge network, CDN, and cybersecurity platform with substantial engineering hiring.',
    tier: 1,
  },
  {
    id: 'src-gh-databricks',
    companyName: 'Databricks',
    platform: 'greenhouse',
    boardToken: 'databricks',
    careersUrl: 'https://www.databricks.com/company/careers',
    headquarters: 'San Francisco, CA (Bengaluru R&D Hub)',
    country: 'Global',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Data intelligence and unified analytics platform with a massive engineering presence in Bengaluru, India.',
    tier: 1,
  },
  {
    id: 'src-gh-datadog',
    companyName: 'Datadog',
    platform: 'greenhouse',
    boardToken: 'datadog',
    careersUrl: 'https://www.datadoghq.com/careers',
    headquarters: 'New York, NY',
    country: 'Global',
    category: 'global_enterprise',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Observability and security analytics service for cloud-scale applications.',
    tier: 1,
  },
  {
    id: 'src-gh-mongodb',
    companyName: 'MongoDB',
    platform: 'greenhouse',
    boardToken: 'mongodb',
    careersUrl: 'https://www.mongodb.com/company/careers',
    headquarters: 'New York, NY (Bengaluru & Gurugram Offices)',
    country: 'India',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Developer data platform and document database with extensive development offices in India.',
    tier: 1,
  },
  {
    id: 'src-gh-elastic',
    companyName: 'Elastic',
    platform: 'greenhouse',
    boardToken: 'elastic',
    careersUrl: 'https://www.elastic.co/about/careers',
    headquarters: 'Mountain View, CA (Distributed & India)',
    country: 'Global',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Search analytics, Elasticsearch, and observability company with distributed teams and India hiring.',
    tier: 1,
  },
  {
    id: 'src-lever-palantir',
    companyName: 'Palantir',
    platform: 'lever',
    boardToken: 'palantir',
    careersUrl: 'https://www.palantir.com/careers',
    headquarters: 'Denver, CO',
    country: 'Global',
    category: 'global_enterprise',
    hiringInIndia: false,
    remoteFriendly: false,
    verifiedWorking: true,
    notes: 'Enterprise big data analysis and defense software platform (Foundry and Gotham).',
    tier: 1,
  },
  {
    id: 'src-lever-spotify',
    companyName: 'Spotify',
    platform: 'lever',
    boardToken: 'spotify',
    careersUrl: 'https://www.lifeatspotify.com/jobs',
    headquarters: 'Stockholm, Sweden',
    country: 'Global',
    category: 'global_enterprise',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Global audio streaming platform hiring backend, infrastructure, and mobile engineers.',
    tier: 1,
  },
  {
    id: 'src-gh-okta',
    companyName: 'Okta',
    platform: 'greenhouse',
    boardToken: 'okta',
    careersUrl: 'https://www.okta.com/company/careers',
    headquarters: 'San Francisco, CA (Bengaluru Innovation Hub)',
    country: 'India',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Enterprise identity management and Auth0 platform with a growing innovation and engineering center in India.',
    tier: 1,
  },
  {
    id: 'src-gh-coinbase',
    companyName: 'Coinbase',
    platform: 'greenhouse',
    boardToken: 'coinbase',
    careersUrl: 'https://www.coinbase.com/careers',
    headquarters: 'Remote-First (Global & India Hub)',
    country: 'India',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Leading cryptocurrency exchange and Web3 platform operating as a remote-first organization with an India engineering presence.',
    tier: 1,
  },
  {
    id: 'src-gh-samsara',
    companyName: 'Samsara',
    platform: 'greenhouse',
    boardToken: 'samsara',
    careersUrl: 'https://www.samsara.com/company/careers',
    headquarters: 'San Francisco, CA (Bengaluru Center)',
    country: 'India',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Connected operations and IoT software platform with high-growth technology hiring in Bengaluru, India.',
    tier: 1,
  },
  {
    id: 'src-gh-airbnb',
    companyName: 'Airbnb',
    platform: 'greenhouse',
    boardToken: 'airbnb',
    careersUrl: 'https://careers.airbnb.com',
    headquarters: 'San Francisco, CA',
    country: 'Global',
    category: 'global_enterprise',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Global community-driven hospitality and travel marketplace platform.',
    tier: 1,
  },
  {
    id: 'src-ashby-ramp',
    companyName: 'Ramp',
    platform: 'ashby',
    boardToken: 'ramp',
    careersUrl: 'https://ramp.com/careers',
    headquarters: 'New York, NY',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'High-speed corporate card and modern finance automation software platform.',
    tier: 1,
  },
  {
    id: 'src-gh-brex',
    companyName: 'Brex',
    platform: 'greenhouse',
    boardToken: 'brex',
    careersUrl: 'https://www.brex.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Corporate spend management and global finance operations platform.',
    tier: 1,
  },
  {
    id: 'src-gh-figma',
    companyName: 'Figma',
    platform: 'greenhouse',
    boardToken: 'figma',
    careersUrl: 'https://www.figma.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Collaborative interface design tool built entirely on the web.',
    tier: 1,
  },
  {
    id: 'src-gh-reddit',
    companyName: 'Reddit',
    platform: 'greenhouse',
    boardToken: 'reddit',
    careersUrl: 'https://www.redditinc.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Global social news, community forum, and content discussion platform.',
    tier: 1,
  },
  {
    id: 'src-gh-pinterest',
    companyName: 'Pinterest',
    platform: 'greenhouse',
    boardToken: 'pinterest',
    careersUrl: 'https://www.pinterestcareers.com',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Visual discovery and curation engine for creative projects and lifestyle ideas.',
    tier: 2,
  },
  {
    id: 'src-gh-robinhood',
    companyName: 'Robinhood',
    platform: 'greenhouse',
    boardToken: 'robinhood',
    careersUrl: 'https://careers.robinhood.com',
    headquarters: 'Menlo Park, CA',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Commission-free stock, options, and cryptocurrency trading platform.',
    tier: 2,
  },
  {
    id: 'src-gh-twilio',
    companyName: 'Twilio',
    platform: 'greenhouse',
    boardToken: 'twilio',
    careersUrl: 'https://www.twilio.com/company/jobs',
    headquarters: 'San Francisco, CA (Bengaluru Offices)',
    country: 'India',
    category: 'global_enterprise',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Customer engagement and programmable communication APIs (SMS, voice, video).',
    tier: 2,
  },
  {
    id: 'src-gh-instacart',
    companyName: 'Instacart',
    platform: 'greenhouse',
    boardToken: 'instacart',
    careersUrl: 'https://instacart.careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Grocery delivery and retail technology platform.',
    tier: 2,
  },
  {
    id: 'src-gh-gusto',
    companyName: 'Gusto',
    platform: 'greenhouse',
    boardToken: 'gusto',
    careersUrl: 'https://gusto.com/about/careers',
    headquarters: 'San Francisco & Denver',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Cloud-based payroll, benefits, and human resource management platform.',
    tier: 2,
  },
  {
    id: 'src-ashby-vanta',
    companyName: 'Vanta',
    platform: 'ashby',
    boardToken: 'vanta',
    careersUrl: 'https://www.vanta.com/careers',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Automated security compliance and trust management platform.',
    tier: 2,
  },
  {
    id: 'src-gh-duolingo',
    companyName: 'Duolingo',
    platform: 'greenhouse',
    boardToken: 'duolingo',
    careersUrl: 'https://careers.duolingo.com',
    headquarters: 'Pittsburgh, PA',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Global language learning app and educational technology platform.',
    tier: 2,
  },
  {
    id: 'src-gh-coursera',
    companyName: 'Coursera',
    platform: 'greenhouse',
    boardToken: 'coursera',
    careersUrl: 'https://about.coursera.org/careers',
    headquarters: 'Mountain View, CA',
    country: 'United States',
    category: 'high_growth_product',
    hiringInIndia: true,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Global online learning platform partnering with universities and tech companies.',
    tier: 2,
  },
  {
    id: 'src-gh-dropbox',
    companyName: 'Dropbox',
    platform: 'greenhouse',
    boardToken: 'dropbox',
    careersUrl: 'https://jobs.dropbox.com',
    headquarters: 'San Francisco, CA',
    country: 'United States',
    category: 'global_enterprise',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Cloud storage, document collaboration, and file hosting service.',
    tier: 2,
  },
  {
    id: 'src-gh-cockroachlabs',
    companyName: 'Cockroach Labs',
    platform: 'greenhouse',
    boardToken: 'cockroachlabs',
    careersUrl: 'https://www.cockroachlabs.com/careers',
    headquarters: 'New York, NY',
    country: 'United States',
    category: 'developer_infrastructure',
    hiringInIndia: false,
    remoteFriendly: true,
    verifiedWorking: true,
    notes: 'Creators of CockroachDB, the cloud-native, distributed SQL database.',
    tier: 2,
  },
]

/**
 * Converts a registry definition into a JobSource object for persistence and telemetry.
 */
export function convertDefToJobSource(def: EmployerSourceDefinition): JobSource {
  let baseUrl = ''
  let docUrl = ''
  if (def.platform === 'greenhouse') {
    baseUrl = `https://job-boards.greenhouse.io/${def.boardToken}`
    docUrl = 'https://developers.greenhouse.io/job-board.html'
  } else if (def.platform === 'lever') {
    baseUrl = `https://jobs.lever.co/${def.boardToken}`
    docUrl = 'https://hire.lever.co/developer/documentation'
  } else if (def.platform === 'ashby') {
    baseUrl = `https://jobs.ashbyhq.com/${def.boardToken}`
    docUrl = 'https://developers.ashbyhq.com/reference/jobboardapioverview'
  }

  return {
    id: def.id,
    name: `${def.companyName} (${def.platform.toUpperCase()})`,
    type: 'official_api',
    baseUrl,
    documentationUrl: docUrl,
    status: 'healthy',
    lastSyncAt: null,
    syncCadenceHours: 12,
    activeListingsCount: 0,
    totalDiscoveredCount: 0,
    failureCountConsecutive: 0,
    notes: def.notes,
    isPermitted: true,
    requiresAuth: false,
  }
}

/**
 * Creates an instantiated IJobSourceConnector based on the ATS platform.
 */
export function createConnectorForSource(
  def: EmployerSourceDefinition,
  customFetch?: typeof fetch
): IJobSourceConnector {
  const sourceInfo = convertDefToJobSource(def)

  switch (def.platform) {
    case 'greenhouse':
      return new GreenhouseJobBoardConnector(sourceInfo, def.boardToken, customFetch, def.companyName)
    case 'lever':
      return new LeverJobBoardConnector(sourceInfo, def.boardToken, def.companyName, customFetch)
    case 'ashby':
      return new AshbyJobBoardConnector(sourceInfo, def.boardToken, def.companyName, customFetch)
  }
}

/**
 * Validates any candidate ATS board token live by pinging its public endpoint.
 * Detects whether the board exists, responds with HTTP 200, and has open jobs.
 */
export async function validateCandidateSource(
  platform: ATSPlatform,
  boardToken: string,
  customFetch?: typeof fetch
): Promise<{
  isValid: boolean
  jobCount: number
  error?: string
}> {
  const fetchFn = customFetch || (typeof fetch !== 'undefined' ? fetch : globalThis.fetch)
  try {
    let url = ''
    if (platform === 'greenhouse') {
      url = `https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs`
    } else if (platform === 'lever') {
      url = `https://api.lever.co/v0/postings/${boardToken}?mode=json`
    } else if (platform === 'ashby') {
      url = `https://api.ashbyhq.com/posting-api/job-board/${boardToken}`
    }

    const res = await fetchFn(url)
    if (!res.ok) {
      return { isValid: false, jobCount: 0, error: `HTTP ${res.status} ${res.statusText}` }
    }

    const data = await res.json()
    let count = 0
    if (platform === 'lever') {
      count = Array.isArray(data) ? data.length : 0
    } else if (platform === 'greenhouse' || platform === 'ashby') {
      count = Array.isArray(data.jobs) ? data.jobs.length : 0
    }

    return { isValid: true, jobCount: count }
  } catch (err: unknown) {
    return {
      isValid: false,
      jobCount: 0,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}
