import fs from 'fs';

const targeted = [
  { name: 'MongoDB', slugs: ['mongodb', 'mongo'] },
  { name: 'Elastic', slugs: ['elastic', 'elasticsearch'] },
  { name: 'Confluent', slugs: ['confluent'] },
  { name: 'Rubrik', slugs: ['rubrik'] },
  { name: 'Cohesity', slugs: ['cohesity'] },
  { name: 'Nutanix', slugs: ['nutanix'] },
  { name: 'CrowdStrike', slugs: ['crowdstrike'] },
  { name: 'Palo Alto Networks', slugs: ['paloaltonetworks', 'paloalto'] },
  { name: 'Fortinet', slugs: ['fortinet'] },
  { name: 'Razorpay', slugs: ['razorpay'] },
  { name: 'CRED', slugs: ['cred', 'dreamplug'] },
  { name: 'Groww', slugs: ['groww'] },
  { name: 'PhonePe', slugs: ['phonepe'] },
  { name: 'Swiggy', slugs: ['swiggy'] },
  { name: 'Zomato', slugs: ['zomato'] },
  { name: 'Delhivery', slugs: ['delhivery'] },
  { name: 'Urban Company', slugs: ['urbancompany', 'urbanclap'] },
  { name: 'Lenskart', slugs: ['lenskart'] },
  { name: 'Nykaa', slugs: ['nykaa'] },
  { name: 'Zerodha', slugs: ['zerodha'] },
  { name: 'CoinSwitch', slugs: ['coinswitch', 'coinswitchkuber'] },
  { name: 'CoinDCX', slugs: ['coindcx', 'nebrex'] },
  { name: 'Rapido', slugs: ['rapido', 'roppen'] },
  { name: 'Whatfix', slugs: ['whatfix'] },
  { name: 'Amagi', slugs: ['amagi', 'amagimedia'] },
  { name: 'Innovaccer', slugs: ['innovaccer'] },
  { name: 'LeadSquared', slugs: ['leadsquared'] },
  { name: 'CleverTap', slugs: ['clevertap'] },
  { name: 'MoEngage', slugs: ['moengage'] },
  { name: 'Yellow.ai', slugs: ['yellowai', 'yellowmessenger'] },
  { name: 'Exotel', slugs: ['exotel'] },
  { name: 'Wingify', slugs: ['wingify'] },
  { name: 'Hasura', slugs: ['hasura'] },
  { name: 'Appsmith', slugs: ['appsmith'] },
  { name: 'Postman', slugs: ['postman'] },
  { name: 'BrowserStack', slugs: ['browserstack'] },
  { name: 'Thoughtworks', slugs: ['thoughtworks'] },
  { name: 'Nagarro', slugs: ['nagarro'] },
  { name: 'Endava', slugs: ['endava'] },
  { name: 'Globant', slugs: ['globant'] },
  { name: 'EPAM Systems', slugs: ['epam', 'epamsystems'] },
  { name: 'Virtusa', slugs: ['virtusa'] },
  { name: 'Persistent Systems', slugs: ['persistent', 'persistentsystems'] },
  { name: 'Coforge', slugs: ['coforge', 'niit-tech'] },
  { name: 'Happiest Minds', slugs: ['happiestminds'] },
];

async function check() {
  for (const t of targeted) {
    for (const slug of t.slugs) {
      // Greenhouse
      try {
        const gh = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=false`, { signal: AbortSignal.timeout(2500) });
        if (gh.status === 200) {
          const d = await gh.json();
          if (d?.jobs?.length > 0) {
            console.log(`[TARGET MATCH GH] ${t.name} -> slug: ${slug} (${d.jobs.length} jobs)`);
          }
        }
      } catch {}
      // Ashby
      try {
        const ash = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}`, { signal: AbortSignal.timeout(2500) });
        if (ash.status === 200) {
          const d = await ash.json();
          if (d?.jobs?.length > 0) {
            console.log(`[TARGET MATCH ASHBY] ${t.name} -> slug: ${slug} (${d.jobs.length} jobs)`);
          }
        }
      } catch {}
      // Lever
      try {
        const lev = await fetch(`https://api.lever.co/v0/postings/${slug}?limit=1`, { signal: AbortSignal.timeout(2500) });
        if (lev.status === 200) {
          const d = await lev.json();
          if (Array.isArray(d) && d.length > 0) {
            console.log(`[TARGET MATCH LEVER] ${t.name} -> slug: ${slug} (${d.length} jobs)`);
          }
        }
      } catch {}
    }
  }
}

check().catch(console.error);
