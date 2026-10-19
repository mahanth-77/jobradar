import fs from 'fs';

const extraSlugs = [
  { name: 'Electronic Arts (EA)', slug: 'ea' },
  { name: 'Tata Elxsi', slug: 'tataelxsi' },
  { name: 'Dailyhunt', slug: 'dailyhunt' },
  { name: 'VerSe Innovation (Dailyhunt)', slug: 'verse' },
  { name: 'BookMyShow', slug: 'bookmyshow' },
  { name: 'ShareChat', slug: 'sharechat' },
  { name: 'Gameskraft', slug: 'gameskraft' },
  { name: 'Nazara Technologies', slug: 'nazara' },
  { name: 'MakeMyTrip', slug: 'makemytrip' },
  { name: 'ixigo', slug: 'ixigo' },
  { name: 'redBus', slug: 'redbus' },
  { name: 'Yatra', slug: 'yatra' },
  { name: 'OYO', slug: 'oyorooms' },
  { name: 'Practo', slug: 'practo' },
  { name: 'PharmEasy', slug: 'pharmeasy' },
  { name: 'Healthify', slug: 'healthifyme' },
  { name: 'Cult.fit', slug: 'cultfit' },
  { name: 'Licious', slug: 'licious' },
  { name: 'Country Delight', slug: 'countrydelight' },
  { name: 'Wakefit', slug: 'wakefit' },
  { name: 'Setu', slug: 'setu' },
  { name: 'M2P Fintech', slug: 'm2p' },
  { name: 'Decentro', slug: 'decentro' },
  { name: 'KreditBee', slug: 'kreditbee' },
  { name: 'Moneyview', slug: 'moneyview' },
  { name: 'Lendingkart', slug: 'lendingkart' },
  { name: 'InsuranceDekho', slug: 'insurancedekho' },
  { name: 'Fibe', slug: 'fibe' },
  { name: 'InCred', slug: 'incred' },
  { name: 'Yubi', slug: 'yubi' },
  { name: 'Fam', slug: 'fam' },
  { name: 'Shadowfax', slug: 'shadowfax' },
  { name: 'ElasticRun', slug: 'elasticrun' },
  { name: 'Securonix', slug: 'securonix' },
  { name: 'Pocket FM', slug: 'pocketfm' },
  { name: 'WinZO', slug: 'winzo' },
  { name: 'JetSynthesys', slug: 'jetsynthesys' },
  { name: 'Physics Wallah', slug: 'physicswallah' },
  { name: 'Unacademy', slug: 'unacademy' },
  { name: 'upGrad', slug: 'upgrad' },
  { name: 'Vedantu', slug: 'vedantu' },
  { name: 'Testbook', slug: 'testbook' },
];

async function checkExtra() {
  for (const item of extraSlugs) {
    try {
      const gh = await fetch(`https://boards-api.greenhouse.io/v1/boards/${item.slug}/jobs?content=false`, { signal: AbortSignal.timeout(2000) });
      if (gh.status === 200) {
        const d = await gh.json();
        if (d?.jobs?.length > 0) {
          console.log(`[EXTRA GH] ${item.name} (${item.slug}): ${d.jobs.length} jobs`);
        }
      }
    } catch {}
    try {
      const ash = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${item.slug}`, { signal: AbortSignal.timeout(2000) });
      if (ash.status === 200) {
        const d = await ash.json();
        if (d?.jobs?.length > 0) {
          console.log(`[EXTRA ASHBY] ${item.name} (${item.slug}): ${d.jobs.length} jobs`);
        }
      }
    } catch {}
    try {
      const lev = await fetch(`https://api.lever.co/v0/postings/${item.slug}?limit=1`, { signal: AbortSignal.timeout(2000) });
      if (lev.status === 200) {
        const d = await lev.json();
        if (Array.isArray(d) && d.length > 0) {
          console.log(`[EXTRA LEVER] ${item.name} (${item.slug}): ${d.length} jobs`);
        }
      }
    } catch {}
  }
}

checkExtra().catch(console.error);
