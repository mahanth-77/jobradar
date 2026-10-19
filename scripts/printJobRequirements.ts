import https from 'https';

function fetchJson(url: string): Promise<any> {
  return new Promise((resolve) => {
    https.get(url, { headers: { 'User-Agent': 'JobRadar/1.0' } }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch { resolve(null); }
      });
    }).on('error', () => resolve(null));
  });
}

function cleanHtml(str: string): string {
  return (str || '')
    .replace(/<br\s*[\/]?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

async function main() {
  // 1. Canonical 8249005
  console.log('================ 1. CANONICAL LINUX (8249005) ================');
  const can = await fetchJson('https://boards-api.greenhouse.io/v1/boards/canonical/jobs/8249005');
  const canText = cleanHtml(can.content);
  console.log('Location:', can.location?.name);
  // print paragraphs matching requirement or graduate
  const canLines = canText.split('\n').filter(l => l.trim().length > 0);
  for (let i = 0; i < canLines.length; i++) {
    if (/graduate|degree|bachelor|experience|remote|india|location/i.test(canLines[i])) {
      console.log(`[Line ${i}]:`, canLines[i]);
    }
  }

  // 2. Zscaler 5261571007
  console.log('\n================ 2. ZSCALER JAVA (5261571007) ================');
  const zs = await fetchJson('https://boards-api.greenhouse.io/v1/boards/zscaler/jobs/5261571007');
  const zsText = cleanHtml(zs.content);
  console.log('Location:', zs.location?.name);
  const zsLines = zsText.split('\n').filter(l => l.trim().length > 0);
  for (let i = 0; i < zsLines.length; i++) {
    if (/experience|qualif|degree|bachelor|java|responsibilit/i.test(zsLines[i])) {
      console.log(`[Line ${i}]:`, zsLines[i]);
    }
  }

  // 3. Safe Security 6c2f5678-38a5-40ac-a0d7-f5274a1fd620
  console.log('\n================ 3. SAFE SECURITY SDE-I ================');
  const safe = await fetchJson('https://api.lever.co/v0/postings/safe/6c2f5678-38a5-40ac-a0d7-f5274a1fd620');
  console.log('Location:', safe?.categories?.location);
  console.log('DescriptionPlain:\n', safe?.descriptionPlain);
  console.log('AdditionalPlain:\n', safe?.additionalPlain);

  // 4. Stripe 8031833
  console.log('\n================ 4. STRIPE INTERN (8031833) ================');
  const stripe = await fetchJson('https://boards-api.greenhouse.io/v1/boards/stripe/jobs/8031833');
  const strText = cleanHtml(stripe.content);
  console.log('Location:', stripe.location?.name);
  const strLines = strText.split('\n').filter(l => l.trim().length > 0);
  for (let i = 0; i < strLines.length; i++) {
    if (/intern|student|enroll|graduat|degree|year|qualif/i.test(strLines[i])) {
      console.log(`[Line ${i}]:`, strLines[i]);
    }
  }
}

main().catch(console.error);
