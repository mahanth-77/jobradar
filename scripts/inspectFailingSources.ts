import { DiscoveryEngine } from '../src/services/connectors/discoveryEngine';

async function main() {
  const engine = new DiscoveryEngine();
  const report = await engine.runSync({ concurrency: 10 });
  console.log('Errors:', report.errors);
  const failing = report.companyScans.filter(c => c.outcome === 'failed' || c.error);
  console.log('Failing companies:');
  failing.forEach(f => console.log(`- ${f.companyName} (${f.platform}): ${f.error}`));
}

main();
