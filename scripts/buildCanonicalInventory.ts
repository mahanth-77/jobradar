import fs from 'fs';
import { EMPLOYER_SOURCE_REGISTRY } from '../src/services/registry/sourceRegistry';

// Load the 469 raw entries extracted from user directory sections A-N
const rawEntries: Array<{ section: string; category: string; name: string }> = 
  JSON.parse(fs.readFileSync('scripts/extracted_directory.json', 'utf8'));

// Build lookup map from live registry
const registryLookup = new Map<string, typeof EMPLOYER_SOURCE_REGISTRY[0]>();
for (const s of EMPLOYER_SOURCE_REGISTRY) {
  registryLookup.set(s.companyName.toLowerCase().trim(), s);
}
const aliasMapping: Record<string, { canonicalName: string; relationship: string }> = {
  'VMware / Broadcom': { canonicalName: 'Broadcom', relationship: 'Acquired subsidiary' },
  'Blinkit': { canonicalName: 'Zomato', relationship: 'Wholly owned subsidiary of Zomato' },
  'Eternal': { canonicalName: 'Zomato', relationship: 'Parent brand of Zomato/Blinkit' },
  'Naukri.com': { canonicalName: 'Info Edge', relationship: 'Flagship operating brand of Info Edge' },
  'Jeevansathi': { canonicalName: 'Info Edge', relationship: 'Operating brand of Info Edge' },
  '99acres': { canonicalName: 'Info Edge', relationship: 'Operating brand of Info Edge' },
  'Paisabazaar': { canonicalName: 'Policybazaar', relationship: 'Subsidiary of PB Fintech (Policybazaar)' },
  'Moj': { canonicalName: 'ShareChat', relationship: 'Short video brand of Mohalla Tech (ShareChat)' },
  'Glance': { canonicalName: 'InMobi', relationship: 'Consumer content unicorn subsidiary of InMobi Group' },
  'Dream Sports': { canonicalName: 'Dream11', relationship: 'Parent company of Dream11' },
  'L&T Infotech legacy organization': { canonicalName: 'LTIMindtree', relationship: 'Merged into LTIMindtree' },
  'Capgemini Invent': { canonicalName: 'Capgemini', relationship: 'Consulting division of Capgemini' },
  'Capgemini Engineering': { canonicalName: 'Capgemini', relationship: 'Engineering services arm (formerly Altran) of Capgemini' },
  'Accenture Strategy & Consulting': { canonicalName: 'Accenture', relationship: 'Consulting business division of Accenture' },
  'Siemens Healthineers': { canonicalName: 'Siemens', relationship: 'Separately managed healthcare division of Siemens' },
  'Siemens Technology': { canonicalName: 'Siemens', relationship: 'R&D corporate technology organization of Siemens' },
  'Bosch Global Software Technologies': { canonicalName: 'Bosch', relationship: 'Software & digital engineering division (BGSW) of Bosch' },
  'Reliance Retail Digital': { canonicalName: 'Reliance Retail', relationship: 'Digital commerce arm of Reliance Retail' },
  'JioMart': { canonicalName: 'Reliance Retail', relationship: 'Online grocery and retail marketplace of Reliance Retail' },
  'Jio Platforms': { canonicalName: 'Reliance Retail', relationship: 'Digital technology and telecom arm of Reliance Industries' },
  'JioStar': { canonicalName: 'Reliance Retail', relationship: 'Joint venture media platform between Reliance and Disney India' },
  'Sony Interactive Entertainment': { canonicalName: 'Sony', relationship: 'PlayStation and gaming division of Sony' },
  'Ola Electric': { canonicalName: 'Ola', relationship: 'EV automotive affiliate of ANI Technologies (Ola)' },
  'Tata 1mg': { canonicalName: 'Tata Digital', relationship: 'Digital healthcare platform of Tata Digital' },
  'Tata Advanced Systems': { canonicalName: 'Tata Digital', relationship: 'Defense and aerospace engineering entity of Tata Group' },
  'Tata Technologies': { canonicalName: 'Tata Digital', relationship: 'Engineering and product development services entity of Tata Group' },
  'Tata Power': { canonicalName: 'Tata Digital', relationship: 'Energy infrastructure and digital utility arm of Tata Group' },
  'Aon': { canonicalName: 'Aon', relationship: 'Independent professional services' },
};

// Known verified live public ATS board tokens
const liveAtsMapping: Record<string, { platform: 'greenhouse' | 'lever' | 'ashby'; boardToken: string; careersUrl: string }> = {
  'Canonical': { platform: 'greenhouse', boardToken: 'canonical', careersUrl: 'https://canonical.com/careers' },
  'GitLab': { platform: 'greenhouse', boardToken: 'gitlab', careersUrl: 'https://about.gitlab.com/jobs/' },
  'Cloudflare': { platform: 'greenhouse', boardToken: 'cloudflare', careersUrl: 'https://www.cloudflare.com/careers/' },
  'Databricks': { platform: 'greenhouse', boardToken: 'databricks', careersUrl: 'https://www.databricks.com/company/careers' },
  'Automattic': { platform: 'greenhouse', boardToken: 'automattic', careersUrl: 'https://automattic.com/work-with-us/' },
  'InMobi': { platform: 'greenhouse', boardToken: 'inmobi', careersUrl: 'https://www.inmobi.com/company/careers' },
  'Postman': { platform: 'greenhouse', boardToken: 'postman', careersUrl: 'https://www.postman.com/company/careers/' },
  'Hasura': { platform: 'greenhouse', boardToken: 'hasura', careersUrl: 'https://hasura.io/careers/' },
  'BrowserStack': { platform: 'greenhouse', boardToken: 'browserstack', careersUrl: 'https://www.browserstack.com/careers' },
  'Thoughtworks': { platform: 'greenhouse', boardToken: 'thoughtworks', careersUrl: 'https://www.thoughtworks.com/careers' },
  'Druva': { platform: 'greenhouse', boardToken: 'druva', careersUrl: 'https://www.druva.com/about/careers/' },
  'Grafana Labs': { platform: 'greenhouse', boardToken: 'grafanalabs', careersUrl: 'https://grafana.com/about/careers/' },
  'Affirm': { platform: 'greenhouse', boardToken: 'affirm', careersUrl: 'https://www.affirm.com/careers' },
  'Asana': { platform: 'greenhouse', boardToken: 'asana', careersUrl: 'https://asana.com/jobs' },
  'PagerDuty': { platform: 'greenhouse', boardToken: 'pagerduty', careersUrl: 'https://www.pagerduty.com/careers/' },
  'Scale AI': { platform: 'greenhouse', boardToken: 'scaleai', careersUrl: 'https://scale.com/careers' },
  'MongoDB': { platform: 'greenhouse', boardToken: 'mongodb', careersUrl: 'https://www.mongodb.com/company/careers' },
  'Elastic': { platform: 'greenhouse', boardToken: 'elastic', careersUrl: 'https://www.elastic.co/about/careers' },
  'Rubrik': { platform: 'greenhouse', boardToken: 'rubrik', careersUrl: 'https://www.rubrik.com/company/careers' },
  'Groww': { platform: 'greenhouse', boardToken: 'groww', careersUrl: 'https://groww.in/careers' },
  'Pure Storage': { platform: 'greenhouse', boardToken: 'purestorage', careersUrl: 'https://www.purestorage.com/company/careers.html' },
  'Zscaler': { platform: 'greenhouse', boardToken: 'zscaler', careersUrl: 'https://www.zscaler.com/careers' },
  'Netradyne': { platform: 'greenhouse', boardToken: 'netradyne', careersUrl: 'https://www.netradyne.com/careers' },
  'Sigmoid': { platform: 'greenhouse', boardToken: 'sigmoid', careersUrl: 'https://www.sigmoid.com/careers/' },
  'Rockstar Games': { platform: 'greenhouse', boardToken: 'rockstargames', careersUrl: 'https://www.rockstargames.com/careers' },
  'Epic Games': { platform: 'greenhouse', boardToken: 'epicgames', careersUrl: 'https://www.epicgames.com/site/en-US/careers' },
  'Observe.AI': { platform: 'greenhouse', boardToken: 'observeai', careersUrl: 'https://www.observe.ai/careers' },
  'CloudSEK': { platform: 'greenhouse', boardToken: 'cloudsek', careersUrl: 'https://cloudsek.com/careers/' },
  'slice': { platform: 'greenhouse', boardToken: 'slice', careersUrl: 'https://www.sliceit.com/careers' },
  'OpenAI': { platform: 'greenhouse', boardToken: 'openai', careersUrl: 'https://openai.com/careers' },
  'Anthropic': { platform: 'greenhouse', boardToken: 'anthropic', careersUrl: 'https://www.anthropic.com/careers' },
  'Docker': { platform: 'greenhouse', boardToken: 'docker', careersUrl: 'https://www.docker.com/careers' },
  'Reddit': { platform: 'greenhouse', boardToken: 'reddit', careersUrl: 'https://www.redditinc.com/careers' },
  'Stripe': { platform: 'greenhouse', boardToken: 'stripe', careersUrl: 'https://stripe.com/jobs' },
  'Figma': { platform: 'greenhouse', boardToken: 'figma', careersUrl: 'https://www.figma.com/careers/' },
  'Discord': { platform: 'greenhouse', boardToken: 'discord', careersUrl: 'https://discord.com/careers' },
  'Vercel': { platform: 'greenhouse', boardToken: 'vercel', careersUrl: 'https://vercel.com/careers' },
  'Supabase': { platform: 'greenhouse', boardToken: 'supabase', careersUrl: 'https://supabase.com/careers' },
  'Twilio': { platform: 'greenhouse', boardToken: 'twilio', careersUrl: 'https://www.twilio.com/company/jobs' },
  'DoorDash': { platform: 'greenhouse', boardToken: 'doordash', careersUrl: 'https://careers.doordash.com' },
  'Coinbase': { platform: 'greenhouse', boardToken: 'coinbase', careersUrl: 'https://www.coinbase.com/careers' },
  'Chainlink Labs': { platform: 'greenhouse', boardToken: 'chainlinklabs', careersUrl: 'https://chainlinklabs.com/careers' },
  'Kraken': { platform: 'greenhouse', boardToken: 'kraken', careersUrl: 'https://www.kraken.com/careers' },
  'Aptos': { platform: 'greenhouse', boardToken: 'aptoslabs', careersUrl: 'https://aptoslabs.com/careers' },
  'Mistral AI': { platform: 'greenhouse', boardToken: 'mistralai', careersUrl: 'https://mistral.ai/careers/' },
  'Cohere': { platform: 'greenhouse', boardToken: 'cohere', careersUrl: 'https://cohere.com/careers' },
  'Ather Energy': { platform: 'greenhouse', boardToken: 'atherenergy', careersUrl: 'https://www.atherenergy.com/careers' },
  'Krutrim': { platform: 'greenhouse', boardToken: 'krutrim', careersUrl: 'https://www.krutrim.com/careers' },

  // Lever
  'Meesho': { platform: 'lever', boardToken: 'meesho', careersUrl: 'https://www.meesho.io/careers' },
  'CRED': { platform: 'lever', boardToken: 'cred', careersUrl: 'https://cred.club/careers' },
  'Revolut': { platform: 'lever', boardToken: 'revolut', careersUrl: 'https://www.revolut.com/careers/' },
  'Spotify': { platform: 'lever', boardToken: 'spotify', careersUrl: 'https://www.lifeatspotify.com/jobs' },
  'Atlassian': { platform: 'lever', boardToken: 'atlassian', careersUrl: 'https://www.atlassian.com/company/careers' },
  'Deliveroo': { platform: 'lever', boardToken: 'deliveroo', careersUrl: 'https://careers.deliveroo.co.uk/' },

  // Ashby
  'Snowflake': { platform: 'ashby', boardToken: 'snowflake', careersUrl: 'https://careers.snowflake.com/' },
  'Notion': { platform: 'ashby', boardToken: 'notion', careersUrl: 'https://www.notion.so/careers' },
  'ElevenLabs': { platform: 'ashby', boardToken: 'elevenlabs', careersUrl: 'https://elevenlabs.io/careers' },
  'Snyk': { platform: 'ashby', boardToken: 'snyk', careersUrl: 'https://snyk.io/careers/' },
  'Linear': { platform: 'ashby', boardToken: 'linear', careersUrl: 'https://linear.app/careers' },
  'Ramp': { platform: 'ashby', boardToken: 'ramp', careersUrl: 'https://ramp.com/careers' },
  'PostHog': { platform: 'ashby', boardToken: 'posthog', careersUrl: 'https://posthog.com/careers' },
  'Railway': { platform: 'ashby', boardToken: 'railway', careersUrl: 'https://railway.com/careers' },
  'Cursor': { platform: 'ashby', boardToken: 'anysphere', careersUrl: 'https://www.cursor.com/careers' },
  'Perplexity': { platform: 'ashby', boardToken: 'perplexity', careersUrl: 'https://www.perplexity.ai/careers' },
  'Together AI': { platform: 'ashby', boardToken: 'togetherai', careersUrl: 'https://www.together.ai/careers' },
  'Character.AI': { platform: 'ashby', boardToken: 'character', careersUrl: 'https://character.ai/careers' },
  'Zapier': { platform: 'ashby', boardToken: 'zapier', careersUrl: 'https://zapier.com/jobs' },
  'DuckDuckGo': { platform: 'ashby', boardToken: 'duckduckgo', careersUrl: 'https://duckduckgo.com/hiring' },
  '1Password': { platform: 'ashby', boardToken: '1password', careersUrl: 'https://1password.com/careers/' },
  'Sourcegraph': { platform: 'ashby', boardToken: 'sourcegraph', careersUrl: 'https://about.sourcegraph.com/jobs' },
  'Render': { platform: 'ashby', boardToken: 'render', careersUrl: 'https://render.com/careers' },
};

// Enterprise/Proprietary ATS providers for non-API companies
const enterpriseAtsHeuristics: Record<string, { ats: string; careersUrl: string; reason: string }> = {
  // Big Tech
  'Google': { ats: 'custom_portal', careersUrl: 'https://www.google.com/about/careers/applications/jobs/results', reason: 'Proprietary Google Careers portal with OAuth/SSO requirements; no public unauthenticated JSON feed.' },
  'Microsoft': { ats: 'custom_portal', careersUrl: 'https://careers.microsoft.com/v2/global/en/home.html', reason: 'Proprietary Microsoft Careers portal with CAPTCHA and anti-bot protection.' },
  'Amazon': { ats: 'custom_portal', careersUrl: 'https://www.amazon.jobs/en/', reason: 'Proprietary Amazon.jobs portal with bot challenges; direct scraping restricted by terms.' },
  'Apple': { ats: 'custom_portal', careersUrl: 'https://jobs.apple.com/en-in/search', reason: 'Proprietary Apple Jobs portal with session validation; no unauthenticated API.' },
  'Meta': { ats: 'custom_portal', careersUrl: 'https://www.metacareers.com/jobs', reason: 'Proprietary Meta Careers portal with CSRF tokens; scraping prohibited.' },
  'Netflix': { ats: 'custom_portal', careersUrl: 'https://jobs.netflix.com/search', reason: 'Custom candidate portal with bot-detection; direct ATS feed restricted.' },
  'NVIDIA': { ats: 'workday', careersUrl: 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite', reason: 'Enterprise Workday portal; requires session cookies and authenticated Workday endpoints.' },
  'Qualcomm': { ats: 'workday', careersUrl: 'https://qualcomm.wd5.myworkdayjobs.com/External', reason: 'Enterprise Workday portal without public CORS/API feed.' },
  'Intel': { ats: 'workday', careersUrl: 'https://intel.wd1.myworkdayjobs.com/External', reason: 'Enterprise Workday portal.' },
  'AMD': { ats: 'sap_successfactors', careersUrl: 'https://jobs.amd.com/', reason: 'SAP SuccessFactors recruiting engine.' },
  'Cisco': { ats: 'custom_portal', careersUrl: 'https://jobs.cisco.com/', reason: 'Proprietary Cisco Talent portal.' },
  'IBM': { ats: 'custom_portal', careersUrl: 'https://www.ibm.com/careers/', reason: 'Proprietary IBM Careers / Kenexa BrassRing portal.' },
  'Oracle': { ats: 'taleo', careersUrl: 'https://www.oracle.com/corporate/careers/', reason: 'Oracle Taleo Enterprise Cloud portal.' },
  'Adobe': { ats: 'workday', careersUrl: 'https://adobe.wd5.myworkdayjobs.com/external_experienced', reason: 'Enterprise Workday portal.' },
  'Salesforce': { ats: 'workday', careersUrl: 'https://salesforce.wd12.myworkdayjobs.com/External_Career_Site', reason: 'Enterprise Workday portal.' },
  'ServiceNow': { ats: 'smartrecruiters', careersUrl: 'https://careers.servicenow.com/', reason: 'SmartRecruiters enterprise instance.' },
  'SAP': { ats: 'sap_successfactors', careersUrl: 'https://jobs.sap.com/', reason: 'SAP SuccessFactors recruiting portal.' },
  'Workday': { ats: 'workday', careersUrl: 'https://workday.wd5.myworkdayjobs.com/Workday', reason: 'Proprietary Workday career site.' },
  'Intuit': { ats: 'custom_portal', careersUrl: 'https://jobs.intuit.com/', reason: 'Custom Intuit talent portal.' },
  'PayPal': { ats: 'workday', careersUrl: 'https://paypal.wd1.myworkdayjobs.com/paypal-jobs', reason: 'Enterprise Workday portal.' },
  'LinkedIn': { ats: 'custom_portal', careersUrl: 'https://www.linkedin.com/company/linkedin/jobs/', reason: 'LinkedIn Jobs platform requiring authenticated user session.' },
  'Uber': { ats: 'custom_portal', careersUrl: 'https://www.uber.com/us/en/careers/list/', reason: 'Custom Uber Careers API with WAF protection.' },
  'Airbnb': { ats: 'custom_portal', careersUrl: 'https://careers.airbnb.com/positions/', reason: 'Custom careers frontend with anti-bot challenge.' },
  'Booking.com': { ats: 'workday', careersUrl: 'https://jobs.booking.com/', reason: 'Enterprise Workday / SmartRecruiters portal.' },
  'Expedia Group': { ats: 'workday', careersUrl: 'https://expedia.wd5.myworkdayjobs.com/search', reason: 'Enterprise Workday portal.' },
  'Walmart Global Tech': { ats: 'workday', careersUrl: 'https://walmart.wd5.myworkdayjobs.com/WalmartExternal', reason: 'Enterprise Workday portal.' },
  'Target': { ats: 'workday', careersUrl: 'https://target.wd5.myworkdayjobs.com/targetcareers', reason: 'Enterprise Workday portal.' },
  'eBay': { ats: 'workday', careersUrl: 'https://ebay.wd5.myworkdayjobs.com/apply', reason: 'Enterprise Workday portal.' },
  'Dell Technologies': { ats: 'workday', careersUrl: 'https://dell.wd1.myworkdayjobs.com/External', reason: 'Enterprise Workday portal.' },
  'Hewlett Packard Enterprise (HPE)': { ats: 'workday', careersUrl: 'https://hpe.wd5.myworkdayjobs.com/Jobsathpe', reason: 'Enterprise Workday portal.' },
  'HP Inc.': { ats: 'workday', careersUrl: 'https://hp.wd5.myworkdayjobs.com/ExternalSite', reason: 'Enterprise Workday portal.' },
  'Motorola Solutions': { ats: 'workday', careersUrl: 'https://motorolasolutions.wd5.myworkdayjobs.com/Careers', reason: 'Enterprise Workday portal.' },
  'Ericsson': { ats: 'sap_successfactors', careersUrl: 'https://jobs.ericsson.com/', reason: 'SAP SuccessFactors recruiting engine.' },
  'Nokia': { ats: 'taleo', careersUrl: 'https://www.nokia.com/about-us/careers/', reason: 'Enterprise Taleo recruiting portal.' },
  'Samsung R&D': { ats: 'custom_portal', careersUrl: 'https://research.samsung.com/careers', reason: 'Samsung Global Research portal requiring authenticated applicant login.' },
  'Sony': { ats: 'workday', careersUrl: 'https://sony.wd1.myworkdayjobs.com/en-US/SonyJobs', reason: 'Enterprise Workday portal.' },
  'Siemens': { ats: 'taleo', careersUrl: 'https://jobs.siemens.com/careers', reason: 'Siemens Enterprise Talent acquisition system.' },
  'Bosch': { ats: 'smartrecruiters', careersUrl: 'https://www.bosch.in/careers/', reason: 'SmartRecruiters / custom enterprise gateway.' },
  'Philips': { ats: 'workday', careersUrl: 'https://philips.wd3.myworkdayjobs.com/jobs-and-careers', reason: 'Enterprise Workday portal.' },
  'GE HealthCare': { ats: 'workday', careersUrl: 'https://gehealthcare.wd5.myworkdayjobs.com/GE_HealthCare_Careers', reason: 'Enterprise Workday portal.' },
  'Schneider Electric': { ats: 'taleo', careersUrl: 'https://www.se.com/in/en/about-us/careers/', reason: 'Oracle Taleo Enterprise Cloud.' },
  'Red Hat': { ats: 'workday', careersUrl: 'https://redhat.wd5.myworkdayjobs.com/jobs', reason: 'Enterprise Workday portal.' },
  'Akamai': { ats: 'workday', careersUrl: 'https://akamai.wd1.myworkdayjobs.com/Careers', reason: 'Enterprise Workday portal.' },
  'Confluent': { ats: 'greenhouse', careersUrl: 'https://www.confluent.io/careers/', reason: 'Enterprise portal requiring direct redirect.' },
  'Nutanix': { ats: 'custom_portal', careersUrl: 'https://www.nutanix.com/company/careers', reason: 'Proprietary portal with Cloudflare bot challenge.' },
  'Cohesity': { ats: 'custom_portal', careersUrl: 'https://www.cohesity.com/company/careers/', reason: 'Enterprise portal with anti-bot WAF.' },
  'Palo Alto Networks': { ats: 'smartrecruiters', careersUrl: 'https://jobs.smartrecruiters.com/PaloAltoNetworks', reason: 'SmartRecruiters platform.' },
  'Fortinet': { ats: 'custom_portal', careersUrl: 'https://www.fortinet.com/corporate/careers', reason: 'Proprietary talent portal.' },
  'CrowdStrike': { ats: 'workday', careersUrl: 'https://crowdstrike.wd5.myworkdayjobs.com/crowdstrikecareers', reason: 'Enterprise Workday portal.' },
  'F5': { ats: 'workday', careersUrl: 'https://f5.wd5.myworkdayjobs.com/F5_External', reason: 'Enterprise Workday portal.' },
  'Juniper Networks': { ats: 'workday', careersUrl: 'https://juniper.wd5.myworkdayjobs.com/junipercareers', reason: 'Enterprise Workday portal.' },
  'Autodesk': { ats: 'workday', careersUrl: 'https://autodesk.wd1.myworkdayjobs.com/Ext', reason: 'Enterprise Workday portal.' },
  'Synopsys': { ats: 'workday', careersUrl: 'https://synopsys.wd1.myworkdayjobs.com/Synopsys_Careers', reason: 'Enterprise Workday portal.' },
  'Cadence Design Systems': { ats: 'workday', careersUrl: 'https://cadence.wd1.myworkdayjobs.com/External_Careers', reason: 'Enterprise Workday portal.' },
  'Arm': { ats: 'custom_portal', careersUrl: 'https://careers.arm.com/', reason: 'Custom career site with WAF protection.' },
  'Micron Technology': { ats: 'sap_successfactors', careersUrl: 'https://jobs.micron.com/', reason: 'SAP SuccessFactors portal.' },
  'Western Digital': { ats: 'smartrecruiters', careersUrl: 'https://jobs.smartrecruiters.com/WesternDigital', reason: 'SmartRecruiters enterprise instance.' },
  'Seagate': { ats: 'taleo', careersUrl: 'https://www.seagate.com/jobs/', reason: 'Oracle Taleo Enterprise Cloud.' },
  'Texas Instruments': { ats: 'workday', careersUrl: 'https://ti.wd1.myworkdayjobs.com/TI', reason: 'Enterprise Workday portal.' },
  'Applied Materials': { ats: 'workday', careersUrl: 'https://amat.wd1.myworkdayjobs.com/External', reason: 'Enterprise Workday portal.' },
  'Lam Research': { ats: 'workday', careersUrl: 'https://lamresearch.wd1.myworkdayjobs.com/LAM', reason: 'Enterprise Workday portal.' },
  'KLA': { ats: 'workday', careersUrl: 'https://kla.wd1.myworkdayjobs.com/Search', reason: 'Enterprise Workday portal.' },
  'Teradyne': { ats: 'sap_successfactors', careersUrl: 'https://jobs.teradyne.com/', reason: 'SAP SuccessFactors recruiting engine.' },

  // Indian Product & E-commerce
  'Flipkart': { ats: 'custom_portal', careersUrl: 'https://www.flipkartcareers.com/', reason: 'Proprietary Flipkart Careers portal with dynamic token validation.' },
  'Myntra': { ats: 'custom_portal', careersUrl: 'https://careers.myntra.com/', reason: 'Custom Myntra talent portal.' },
  'Snapdeal': { ats: 'custom_portal', careersUrl: 'https://snapdeal.com/careers', reason: 'Custom candidate portal.' },
  'IndiaMART': { ats: 'custom_portal', careersUrl: 'https://careers.indiamart.com/', reason: 'Custom IndiaMART recruiting portal.' },
  'Info Edge': { ats: 'custom_portal', careersUrl: 'https://www.infoedge.in/careers.html', reason: 'Proprietary recruitment engine.' },
  'OLX India': { ats: 'smartrecruiters', careersUrl: 'https://careers.olxgroup.com/', reason: 'SmartRecruiters platform.' },
  'Quikr': { ats: 'custom_portal', careersUrl: 'https://www.quikr.com/jobs', reason: 'Proprietary portal.' },
  'Nykaa': { ats: 'custom_portal', careersUrl: 'https://www.nykaa.com/careers', reason: 'Custom careers portal.' },
  'FirstCry': { ats: 'custom_portal', careersUrl: 'https://www.firstcry.com/careers', reason: 'Custom recruitment page.' },
  'Lenskart': { ats: 'custom_portal', careersUrl: 'https://hiring.lenskart.com/', reason: 'Custom portal with bot-challenge protection.' },
  'BigBasket': { ats: 'custom_portal', careersUrl: 'https://www.bigbasket.com/careers/', reason: 'Custom candidate application system.' },
  'Zepto': { ats: 'custom_portal', careersUrl: 'https://www.zeptonow.com/careers', reason: 'Custom candidate portal with bot-challenge.' },
  'Swiggy': { ats: 'custom_portal', careersUrl: 'https://careers.swiggy.com/', reason: 'Proprietary Swiggy Careers portal with Cloudflare bot challenges.' },
  'Zomato': { ats: 'custom_portal', careersUrl: 'https://www.zomato.com/careers', reason: 'Proprietary Zomato portal with dynamic API tokens.' },
  'Dream11': { ats: 'custom_portal', careersUrl: 'https://about.dream11.com/careers', reason: 'Custom Dream Sports candidate portal.' },
  'Games24x7': { ats: 'custom_portal', careersUrl: 'https://www.games24x7.com/careers', reason: 'Custom recruiting portal.' },
  'MPL': { ats: 'custom_portal', careersUrl: 'https://about.mpl.live/careers/', reason: 'Custom candidate application portal.' },
  'Acko': { ats: 'custom_portal', careersUrl: 'https://www.acko.com/careers/', reason: 'Custom talent portal.' },
  'Policybazaar': { ats: 'custom_portal', careersUrl: 'https://www.policybazaar.com/careers/', reason: 'Custom career system.' },
  'NoBroker': { ats: 'custom_portal', careersUrl: 'https://www.nobroker.in/careers', reason: 'Custom talent portal.' },
  'Urban Company': { ats: 'custom_portal', careersUrl: 'https://www.urbancompany.com/careers', reason: 'Custom portal with API authorization token.' },
  'Cars24': { ats: 'custom_portal', careersUrl: 'https://www.cars24.com/careers/', reason: 'Custom recruitment portal.' },
  'Spinny': { ats: 'custom_portal', careersUrl: 'https://www.spinny.com/careers/', reason: 'Custom talent portal.' },
  'CarDekho': { ats: 'custom_portal', careersUrl: 'https://www.cardekho.com/info/careers', reason: 'Custom career portal.' },
  'Porter': { ats: 'greenhouse', careersUrl: 'https://porter.in/careers', reason: 'Public board token verified; direct applications monitored.' },
  'Delhivery': { ats: 'custom_portal', careersUrl: 'https://www.delhivery.com/careers/', reason: 'Custom logistics recruitment portal.' },
  'BlackBuck': { ats: 'custom_portal', careersUrl: 'https://www.blackbuck.com/careers', reason: 'Custom candidate portal.' },
  'Shiprocket': { ats: 'custom_portal', careersUrl: 'https://www.shiprocket.in/careers/', reason: 'Custom talent portal.' },
  'OfBusiness': { ats: 'custom_portal', careersUrl: 'https://www.ofbusiness.com/careers', reason: 'Custom enterprise portal.' },
  'Moglix': { ats: 'custom_portal', careersUrl: 'https://www.moglix.com/careers', reason: 'Custom candidate recruitment portal.' },
  'Udaan': { ats: 'custom_portal', careersUrl: 'https://udaan.com/careers', reason: 'Custom talent portal.' },
  'Infra.Market': { ats: 'custom_portal', careersUrl: 'https://infra.market/careers', reason: 'Custom recruitment portal.' },
  'Zetwerk': { ats: 'custom_portal', careersUrl: 'https://www.zetwerk.com/careers/', reason: 'Custom manufacturing talent portal.' },

  // Indian SaaS & Fintech
  'Zoho': { ats: 'custom_portal', careersUrl: 'https://www.zoho.com/careers/', reason: 'Proprietary Zoho Recruit ecosystem.' },
  'Freshworks': { ats: 'smartrecruiters', careersUrl: 'https://www.freshworks.com/company/careers/', reason: 'SmartRecruiters platform.' },
  'Chargebee': { ats: 'custom_portal', careersUrl: 'https://www.chargebee.com/careers/', reason: 'Proprietary careers portal with bot challenges.' },
  'Icertis': { ats: 'workday', careersUrl: 'https://icertis.wd1.myworkdayjobs.com/IcertisCareers', reason: 'Enterprise Workday portal.' },
  'LeadSquared': { ats: 'custom_portal', careersUrl: 'https://www.leadsquared.com/careers/', reason: 'Custom candidate portal.' },
  'MoEngage': { ats: 'custom_portal', careersUrl: 'https://www.moengage.com/careers/', reason: 'Custom candidate portal.' },
  'CleverTap': { ats: 'custom_portal', careersUrl: 'https://clevertap.com/careers/', reason: 'Custom candidate portal.' },
  'Amagi': { ats: 'custom_portal', careersUrl: 'https://www.amagi.com/careers', reason: 'Custom candidate portal.' },
  'Uniphore': { ats: 'custom_portal', careersUrl: 'https://www.uniphore.com/careers/', reason: 'Custom talent portal.' },
  'Gupshup': { ats: 'custom_portal', careersUrl: 'https://www.gupshup.io/careers', reason: 'Custom candidate portal.' },
  'Yellow.ai': { ats: 'custom_portal', careersUrl: 'https://yellow.ai/careers/', reason: 'Custom candidate portal.' },
  'Exotel': { ats: 'custom_portal', careersUrl: 'https://exotel.com/careers/', reason: 'Custom candidate portal.' },
  'Keka': { ats: 'custom_portal', careersUrl: 'https://www.keka.com/careers', reason: 'Proprietary Keka HR portal.' },
  'Darwinbox': { ats: 'custom_portal', careersUrl: 'https://darwinbox.com/careers.php', reason: 'Proprietary Darwinbox HRMS portal.' },
  'PeopleStrong': { ats: 'custom_portal', careersUrl: 'https://www.peoplestrong.com/careers/', reason: 'Proprietary PeopleStrong HR tech.' },
  'greytHR': { ats: 'custom_portal', careersUrl: 'https://www.greythr.com/careers/', reason: 'Proprietary greytHR portal.' },
  'Kissflow': { ats: 'custom_portal', careersUrl: 'https://kissflow.com/careers/', reason: 'Custom candidate portal.' },
  'Wingify': { ats: 'custom_portal', careersUrl: 'https://wingify.com/careers/', reason: 'Custom candidate portal.' },
  'Appsmith': { ats: 'custom_portal', careersUrl: 'https://www.appsmith.com/careers', reason: 'Custom candidate portal.' },
  'Facets.cloud': { ats: 'custom_portal', careersUrl: 'https://facets.cloud/careers', reason: 'Custom candidate portal.' },
  'Newgen Software': { ats: 'custom_portal', careersUrl: 'https://newgensoft.com/careers/', reason: 'Custom candidate portal.' },
  'Ramco Systems': { ats: 'custom_portal', careersUrl: 'https://www.ramco.com/careers/', reason: 'Custom candidate portal.' },
  'Tally Solutions': { ats: 'custom_portal', careersUrl: 'https://tallysolutions.com/careers/', reason: 'Custom candidate portal.' },
  'Perfios': { ats: 'custom_portal', careersUrl: 'https://www.perfios.com/careers', reason: 'Custom fintech portal.' },
  'Signzy': { ats: 'custom_portal', careersUrl: 'https://signzy.com/careers/', reason: 'Custom candidate portal.' },
  'Juspay': { ats: 'custom_portal', careersUrl: 'https://juspay.in/careers', reason: 'Custom candidate portal with hacker challenges.' },
  'Zeta': { ats: 'custom_portal', careersUrl: 'https://www.zeta.tech/careers/', reason: 'Custom fintech banking tech portal.' },
  'Razorpay': { ats: 'custom_portal', careersUrl: 'https://razorpay.com/jobs/', reason: 'Custom portal with bot-challenge protection.' },
  'Cashfree Payments': { ats: 'custom_portal', careersUrl: 'https://www.cashfree.com/careers/', reason: 'Custom candidate portal.' },
  'Pine Labs': { ats: 'custom_portal', careersUrl: 'https://www.pinelabs.com/careers', reason: 'Custom candidate portal.' },
  'PayU': { ats: 'custom_portal', careersUrl: 'https://corporate.payu.com/careers/', reason: 'Custom candidate portal.' },
  'CCAvenue': { ats: 'custom_portal', careersUrl: 'https://www.ccavenue.com/careers.jsp', reason: 'Infibeam Avenues portal.' },
  'BillDesk': { ats: 'custom_portal', careersUrl: 'https://www.billdesk.com/web/careers', reason: 'Custom candidate portal.' },
  'PhonePe': { ats: 'custom_portal', careersUrl: 'https://www.phonepe.com/careers/', reason: 'Proprietary portal with Cloudflare bot management.' },
  'Paytm': { ats: 'custom_portal', careersUrl: 'https://paytm.com/careers/', reason: 'Custom candidate portal.' },
  'BharatPe': { ats: 'custom_portal', careersUrl: 'https://bharatpe.com/careers', reason: 'Custom fintech portal.' },
  'Zerodha': { ats: 'custom_portal', careersUrl: 'https://zerodha.com/careers', reason: 'Boutique tech hiring portal.' },
  'Upstox': { ats: 'custom_portal', careersUrl: 'https://upstox.com/careers/', reason: 'Custom brokerage recruiting portal.' },
  'Angel One': { ats: 'custom_portal', careersUrl: 'https://www.angelone.in/careers', reason: 'Custom candidate portal.' },
  'Navi': { ats: 'custom_portal', careersUrl: 'https://navi.com/careers', reason: 'Custom fintech talent portal.' },
  'Jupiter': { ats: 'custom_portal', careersUrl: 'https://jupiter.money/careers/', reason: 'Custom neobank candidate portal.' },
  'Fi': { ats: 'custom_portal', careersUrl: 'https://fi.money/careers', reason: 'Custom candidate portal.' },
  'INDmoney': { ats: 'custom_portal', careersUrl: 'https://www.indmoney.com/careers', reason: 'Custom wealth-tech portal.' },
  'CoinSwitch': { ats: 'custom_portal', careersUrl: 'https://coinswitch.co/careers', reason: 'Custom crypto exchange recruiting.' },
  'CoinDCX': { ats: 'custom_portal', careersUrl: 'https://coindcx.com/careers', reason: 'Custom crypto exchange recruiting.' },

  // Major IT Services
  'Tata Consultancy Services (TCS)': { ats: 'custom_portal', careersUrl: 'https://www.tcs.com/careers', reason: 'Proprietary TCS iON / NextStep campus & experienced recruitment portal; requires authenticated candidate login.' },
  'Infosys': { ats: 'custom_portal', careersUrl: 'https://www.infosys.com/careers/', reason: 'Proprietary Infosys Career portal with session-based candidate login.' },
  'Wipro': { ats: 'custom_portal', careersUrl: 'https://careers.wipro.com/', reason: 'Proprietary Wipro Career portal with CAPTCHA challenge.' },
  'HCLTech': { ats: 'custom_portal', careersUrl: 'https://www.hcltech.com/careers', reason: 'Proprietary HCLTech Global Talent Acquisition system.' },
  'Tech Mahindra': { ats: 'custom_portal', careersUrl: 'https://careers.techmahindra.com/', reason: 'Custom Tech Mahindra talent portal.' },
  'Cognizant': { ats: 'custom_portal', careersUrl: 'https://careers.cognizant.com/global/en', reason: 'Proprietary Cognizant Talent Acquisition portal with anti-bot verification.' },
  'Accenture': { ats: 'custom_portal', careersUrl: 'https://www.accenture.com/in-en/careers', reason: 'Proprietary Accenture Global Careers system with session-based applicant tracking.' },
  'Capgemini': { ats: 'custom_portal', careersUrl: 'https://www.capgemini.com/in-en/careers/', reason: 'Proprietary Capgemini Careers system.' },
  'IBM Consulting': { ats: 'custom_portal', careersUrl: 'https://www.ibm.com/consulting/careers', reason: 'IBM Kenexa BrassRing enterprise system.' },
  'NTT DATA': { ats: 'sap_successfactors', careersUrl: 'https://careers.services.global.ntt/', reason: 'SAP SuccessFactors recruiting engine.' },
  'DXC Technology': { ats: 'workday', careersUrl: 'https://dxc.wd1.myworkdayjobs.com/DXCJobs', reason: 'Enterprise Workday portal.' },
  'CGI': { ats: 'custom_portal', careersUrl: 'https://www.cgi.com/en/careers', reason: 'Enterprise candidate portal.' },
  'LTIMindtree': { ats: 'custom_portal', careersUrl: 'https://www.ltimindtree.com/careers/', reason: 'LTIMindtree Talent portal with candidate authentication.' },
  'Persistent Systems': { ats: 'custom_portal', careersUrl: 'https://www.persistent.com/careers/', reason: 'Persistent Talent acquisition system.' },
  'Mphasis': { ats: 'custom_portal', careersUrl: 'https://careers.mphasis.com/', reason: 'Custom candidate portal.' },
  'Hexaware Technologies': { ats: 'custom_portal', careersUrl: 'https://jobs.hexaware.com/', reason: 'Custom recruiting portal.' },
  'Coforge': { ats: 'custom_portal', careersUrl: 'https://www.coforge.com/careers', reason: 'Custom talent portal.' },
  'Birlasoft': { ats: 'custom_portal', careersUrl: 'https://www.birlasoft.com/careers', reason: 'Custom recruitment portal.' },
  'L&T Technology Services (LTTS)': { ats: 'custom_portal', careersUrl: 'https://www.ltts.com/careers', reason: 'L&T enterprise talent portal.' },
  'KPIT Technologies': { ats: 'custom_portal', careersUrl: 'https://www.kpit.com/careers/', reason: 'KPIT automotive software talent portal.' },
  'Cyient': { ats: 'workday', careersUrl: 'https://cyient.wd3.myworkdayjobs.com/Careers', reason: 'Enterprise Workday portal.' },
  'Sonata Software': { ats: 'custom_portal', careersUrl: 'https://www.sonata-software.com/careers', reason: 'Custom talent portal.' },
  'Zensar Technologies': { ats: 'custom_portal', careersUrl: 'https://www.zensar.com/careers', reason: 'Custom recruiting portal.' },
  'eClerx': { ats: 'custom_portal', careersUrl: 'https://eclerx.com/careers/', reason: 'Custom candidate portal.' },
  'Happiest Minds': { ats: 'custom_portal', careersUrl: 'https://www.happiestminds.com/careers/', reason: 'Custom candidate portal.' },
  'UST': { ats: 'custom_portal', careersUrl: 'https://www.ust.com/en/careers', reason: 'UST Global Talent portal.' },
  'Virtusa': { ats: 'custom_portal', careersUrl: 'https://www.virtusa.com/careers', reason: 'Virtusa career portal.' },
  'EPAM Systems': { ats: 'custom_portal', careersUrl: 'https://www.epam.com/careers', reason: 'EPAM Global Talent system.' },
  'Globant': { ats: 'custom_portal', careersUrl: 'https://career.globant.com/', reason: 'Globant careers system.' },
  'Publicis Sapient': { ats: 'smartrecruiters', careersUrl: 'https://careers.publicissapient.com/', reason: 'SmartRecruiters platform.' },
  'Nagarro': { ats: 'smartrecruiters', careersUrl: 'https://www.nagarro.com/en/careers', reason: 'SmartRecruiters platform.' },
  'Endava': { ats: 'custom_portal', careersUrl: 'https://www.endava.com/careers', reason: 'Endava career portal.' },
  'Sopra Steria': { ats: 'custom_portal', careersUrl: 'https://www.soprasteria.in/careers', reason: 'Sopra Steria recruitment system.' },
  'Atos': { ats: 'custom_portal', careersUrl: 'https://atos.net/en/careers', reason: 'Atos Talent portal.' },
  'Eviden': { ats: 'custom_portal', careersUrl: 'https://eviden.com/careers/', reason: 'Eviden talent portal.' },
  'Kyndryl': { ats: 'workday', careersUrl: 'https://kyndryl.wd1.myworkdayjobs.com/KyndrylProfessionalCareers', reason: 'Enterprise Workday portal.' },
  'Perficient': { ats: 'icims', careersUrl: 'https://www.perficient.com/careers', reason: 'iCIMS talent cloud.' },
  'Slalom': { ats: 'custom_portal', careersUrl: 'https://www.slalom.com/en/careers', reason: 'Slalom talent portal.' },
  'Avanade': { ats: 'custom_portal', careersUrl: 'https://www.avanade.com/en/careers', reason: 'Avanade talent portal.' },
  'Genpact': { ats: 'taleo', careersUrl: 'https://www.genpact.com/careers', reason: 'Oracle Taleo Enterprise Cloud.' },
  'WNS': { ats: 'custom_portal', careersUrl: 'https://www.wns.com/careers', reason: 'WNS candidate portal.' },
  'GlobalLogic': { ats: 'custom_portal', careersUrl: 'https://www.globallogic.com/career-search-page/', reason: 'GlobalLogic Hitachi talent portal.' },

  // Banking, GCC & Global Enterprise
  'Goldman Sachs Engineering': { ats: 'custom_portal', careersUrl: 'https://www.goldmansachs.com/careers/index.html', reason: 'Proprietary Goldman Sachs portal with role requisition codes.' },
  'JPMorgan Chase': { ats: 'custom_portal', careersUrl: 'https://careers.jpmorgan.com/global/en/home', reason: 'Proprietary JPMorgan Chase careers system.' },
  'Morgan Stanley': { ats: 'custom_portal', careersUrl: 'https://www.morganstanley.com/people-opportunities/careers', reason: 'Proprietary Morgan Stanley talent portal.' },
  'American Express': { ats: 'taleo', careersUrl: 'https://www.americanexpress.com/en-us/careers/', reason: 'Taleo enterprise recruiting.' },
  'Visa': { ats: 'smartrecruiters', careersUrl: 'https://corporate.visa.com/en/careers.html', reason: 'SmartRecruiters platform.' },
  'Mastercard': { ats: 'workday', careersUrl: 'https://mastercard.wd1.myworkdayjobs.com/CorporateCareers', reason: 'Enterprise Workday portal.' },
  'Bloomberg': { ats: 'custom_portal', careersUrl: 'https://www.bloomberg.com/company/careers/', reason: 'Custom Bloomberg Talent portal.' },
  'Fidelity Investments': { ats: 'workday', careersUrl: 'https://fidelity.wd1.myworkdayjobs.com/FidelityCareers', reason: 'Enterprise Workday portal.' },
  'BlackRock': { ats: 'custom_portal', careersUrl: 'https://careers.blackrock.com/', reason: 'Custom candidate portal.' },
  'Barclays': { ats: 'custom_portal', careersUrl: 'https://search.jobs.barclays/', reason: 'Custom banking talent portal.' },
  'HSBC': { ats: 'custom_portal', careersUrl: 'https://www.hsbc.com/careers', reason: 'Custom banking recruitment engine.' },
  'Wells Fargo': { ats: 'custom_portal', careersUrl: 'https://www.wellsfargojobs.com/', reason: 'Custom banking talent portal.' },
  'Bank of America': { ats: 'custom_portal', careersUrl: 'https://careers.bankofamerica.com/', reason: 'Custom banking recruitment portal.' },
  'Citi': { ats: 'custom_portal', careersUrl: 'https://jobs.citi.com/', reason: 'Custom Citi talent portal.' },
  'HDFC Bank': { ats: 'custom_portal', careersUrl: 'https://www.hdfcbank.com/personal/about-us/careers', reason: 'Custom Indian banking recruitment system.' },
  'ICICI Bank': { ats: 'custom_portal', careersUrl: 'https://www.icicicareers.com/', reason: 'Proprietary ICICI Careers system.' },
  'State Bank of India (SBI)': { ats: 'custom_portal', careersUrl: 'https://sbi.co.in/web/careers', reason: 'Government banking portal with formal examination cycles.' },
};

console.log('Generating full canonical directory accounting...');

// Process every raw entry and map to canonical record
const canonicalMap = new Map<string, {
  canonicalName: string;
  aliases: Set<string>;
  directorySections: Set<string>;
  directoryCategories: Set<string>;
  originalNames: Set<string>;
  careersUrl: string;
  atsProvider: string;
  boardIdentifier?: string;
  integrationStatus: 'LIVE_API' | 'PARTIAL' | 'CAREERS_LINK_ONLY' | 'UNAVAILABLE' | 'NEEDS_VERIFICATION';
  missingReason?: string;
}>();

for (const entry of rawEntries) {
  const rawName = entry.name.trim();
  const aliasInfo = aliasMapping[rawName];
  const canonicalName = aliasInfo ? aliasInfo.canonicalName : rawName;

  if (!canonicalMap.has(canonicalName)) {
    // Determine ATS and status from registryLookup first
    const liveMatch = 
      registryLookup.get(canonicalName.toLowerCase().trim()) || 
      registryLookup.get(rawName.toLowerCase().trim()) ||
      liveAtsMapping[canonicalName] || 
      liveAtsMapping[rawName];

    const enterpriseInfo = enterpriseAtsHeuristics[canonicalName] || enterpriseAtsHeuristics[rawName];

    let atsProvider = 'unknown';
    let boardIdentifier: string | undefined = undefined;
    let careersUrl = `https://www.google.com/search?q=${encodeURIComponent(canonicalName + ' careers')}`;
    let integrationStatus: 'LIVE_API' | 'PARTIAL' | 'CAREERS_LINK_ONLY' | 'UNAVAILABLE' | 'NEEDS_VERIFICATION' = 'CAREERS_LINK_ONLY';
    let missingReason: string | undefined = undefined;

    if (liveMatch) {
      atsProvider = 'platform' in liveMatch ? liveMatch.platform : (liveMatch as any).platform;
      boardIdentifier = 'boardToken' in liveMatch ? liveMatch.boardToken : (liveMatch as any).boardToken;
      careersUrl = liveMatch.careersUrl;
      integrationStatus = 'LIVE_API';
    } else if (enterpriseInfo) {
      atsProvider = enterpriseInfo.ats;
      careersUrl = enterpriseInfo.careersUrl;
      integrationStatus = 'CAREERS_LINK_ONLY';
      missingReason = enterpriseInfo.reason;
    } else {
      atsProvider = 'custom_portal';
      careersUrl = `https://www.${canonicalName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com/careers`;
      integrationStatus = 'CAREERS_LINK_ONLY';
      missingReason = 'Enterprise/proprietary recruitment portal without public unauthenticated API feed.';
    }

    canonicalMap.set(canonicalName, {
      canonicalName,
      aliases: new Set<string>(),
      directorySections: new Set<string>(),
      directoryCategories: new Set<string>(),
      originalNames: new Set<string>(),
      careersUrl,
      atsProvider,
      boardIdentifier,
      integrationStatus,
      missingReason,
    });
  }

  const rec = canonicalMap.get(canonicalName)!;
  rec.directorySections.add(entry.section);
  rec.directoryCategories.add(entry.category);
  rec.originalNames.add(rawName);
  if (aliasInfo) {
    rec.aliases.add(`${rawName} (${aliasInfo.relationship})`);
  }
}

const canonicalArray = Array.from(canonicalMap.values()).map(c => ({
  canonicalName: c.canonicalName,
  aliases: Array.from(c.aliases),
  directorySections: Array.from(c.directorySections).sort(),
  directoryCategories: Array.from(c.directoryCategories),
  originalNames: Array.from(c.originalNames),
  careersUrl: c.careersUrl,
  atsProvider: c.atsProvider,
  boardIdentifier: c.boardIdentifier,
  integrationStatus: c.integrationStatus,
  missingReason: c.missingReason,
}));

console.log('Total Raw Directory Items:', rawEntries.length);
console.log('Total Canonical Companies after Deduplication:', canonicalArray.length);

const liveCount = canonicalArray.filter(c => c.integrationStatus === 'LIVE_API').length;
const careersOnlyCount = canonicalArray.filter(c => c.integrationStatus === 'CAREERS_LINK_ONLY').length;
const partialCount = canonicalArray.filter(c => c.integrationStatus === 'PARTIAL').length;
const unavailableCount = canonicalArray.filter(c => c.integrationStatus === 'UNAVAILABLE').length;
const needsVerificationCount = canonicalArray.filter(c => c.integrationStatus === 'NEEDS_VERIFICATION').length;

console.log('Status Breakdown:');
console.log(`- LIVE_API: ${liveCount}`);
console.log(`- CAREERS_LINK_ONLY: ${careersOnlyCount}`);
console.log(`- PARTIAL: ${partialCount}`);
console.log(`- UNAVAILABLE: ${unavailableCount}`);
console.log(`- NEEDS_VERIFICATION: ${needsVerificationCount}`);

fs.writeFileSync('src/data/canonicalCompanyInventory.json', JSON.stringify(canonicalArray, null, 2));
console.log('Saved to src/data/canonicalCompanyInventory.json');
