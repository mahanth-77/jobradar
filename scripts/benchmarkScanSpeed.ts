import { DiscoveryEngine } from '../src/services/connectors/discoveryEngine';

async function main() {
  const engine = new DiscoveryEngine();
  console.log(`Starting scan across ${engine.getRegisteredSourceIds().length} connectors with bounded concurrency...`);
  const t0 = Date.now();
  const report = await engine.runSync({ concurrency: 10 });
  const duration = (Date.now() - t0) / 1000;
  console.log(`Scan completed in ${duration.toFixed(2)}s`);
  console.log(`Outcome: ${report.outcome}`);
  console.log(`Total Sources: ${report.totalSourcesChecked}`);
  console.log(`Items Fetched: ${report.totalItemsFetched}`);
  console.log(`Valid Jobs Ingested: ${report.validJobsIngested}`);
  console.log(`Errors: ${report.errors.length}`);
}

main();
